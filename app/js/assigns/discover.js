// Finds the assign parameters inside the parameter table the editor already extracted from the
// user's own BOSS TONE STUDIO (GT.addr: key -> [b2, b3, size], GT.defs: static tables).
// Nothing is hardcoded about key names beyond the loose patterns below, so the editor keeps
// working if a name differs; whatever it cannot map is still listed and editable as a raw value.

import { SLOT_COUNT, DEFAULT_SOURCES } from './schema.js';

const KEY_RE = /^assign_?(\d+)_?(.*)$/i;

// logical field -> pattern for the part of the key after "assignN_"
const FIELD_RULES = [
  ['enabled', /^(sw|switch|on_?off)$/i],
  ['source', /^(source|src)$/i],
  ['mode', /^(source_?mode|mode)$/i],
  ['target', /^target$/i],
  ['min', /^(target_?)?min(imum)?$/i],
  ['max', /^(target_?)?max(imum)?$/i],
  ['actLo', /^act(ive)?_?(range_?)?(lo|low)$/i],
  ['actHi', /^act(ive)?_?(range_?)?(hi|high)$/i],
  ['intTrigger', /^int(ernal)?_?(pedal_?|pdl_?)?trig(ger)?$/i],
  ['intTime', /^int(ernal)?_?(pedal_?|pdl_?)?time$/i],
  ['intCurve', /^int(ernal)?_?(pedal_?|pdl_?)?curve$/i],
  ['waveRate', /^wave_?(pedal_?|pdl_?)?rate$/i],
  ['waveForm', /^wave_?(pedal_?|pdl_?)?(form|shape)$/i],
];

// A definitions table that is a plain list of names -> [{ val, name }]
function asList(v) {
  if (!Array.isArray(v) || !v.length) return null;
  const out = v.map((x, i) => {
    if (typeof x === 'string') return { val: i, name: x };
    if (x && typeof x === 'object' && 'name' in x) return { val: x.val ?? i, name: String(x.name) };
    return null;
  });
  return out.every(Boolean) ? out : null;
}

const kindOf = (name) => {
  if (/wave/i.test(name)) return 'wave';
  if (/^int/i.test(name)) return 'int';
  if (/exp(?!.*sw)|pedal/i.test(name)) return 'pedal';
  return 'button';
};

// Shape check for the user's local names file: { targets: [{ id, group, name }] }
export function validateNames(o) {
  return !!o && Array.isArray(o.targets) && o.targets.length > 0 && o.targets.every(
    (t) => Number.isInteger(t.id) && typeof t.group === 'string' && typeof t.name === 'string');
}

// names: optional { targets: [{ id, group, name }] } from the user's own local file (see integration.js)
export function discoverAssigns(GT, names = null) {
  const addr = GT?.addr ?? {};
  const slots = Array.from({ length: SLOT_COUNT }, () => ({})); // suffix -> key
  for (const key of Object.keys(addr)) {
    const m = KEY_RE.exec(key);
    if (!m) continue;
    const i = Number(m[1]) - 1;
    if (i >= 0 && i < SLOT_COUNT) slots[i][m[2]] = key;
  }
  const found = slots.some((s) => Object.keys(s).length > 0);

  // Same suffix for every slot: decide the logical mapping once.
  const suffixes = [...new Set(slots.flatMap((s) => Object.keys(s)))];
  const suffixOf = {};
  for (const [logical, re] of FIELD_RULES) {
    const hit = suffixes.find((sfx) => re.test(sfx));
    if (hit !== undefined) suffixOf[logical] = hit;
  }
  const mapped = new Set(Object.keys(suffixOf));
  const mappedSuffixes = new Set(Object.values(suffixOf));
  const keyOf = (i, logical) => (suffixOf[logical] === undefined ? null : slots[i][suffixOf[logical]] ?? null);

  const allKeys = new Set(slots.flatMap((s) => Object.values(s)));
  const extras = (i) => Object.entries(slots[i])
    .filter(([sfx]) => !mappedSuffixes.has(sfx))
    .map(([sfx, key]) => ({ key, label: sfx || key, size: addr[key]?.[2] ?? 1 }));

  // Name/limit tables the original app ships, if we can recognise them.
  const defs = GT?.defs ?? {};
  const tables = Object.entries(defs).filter(([name]) => /assign|ctl|exp|source|target/i.test(name));
  // Only tables that are explicitly about ASSIGN count: a loose "source" match once picked the
  // unrelated QUICK_SETTING_WRITE_SOURCE list and labelled every assign "PREAMP B".
  const pick = (re, minLen = 0) => tables
    .filter(([name, v]) => re.test(name) && asList(v) && asList(v).length >= minLen)
    .sort((a, b) => asList(b[1]).length - asList(a[1]).length)[0];
  const srcT = pick(/assign.*(source|src)|(source|src).*assign/i);
  const tgtT = pick(/assign.*target|target.*assign/i, 10);

  let sources = srcT ? asList(srcT[1]).map((e) => ({ id: e.val, label: e.name, kind: kindOf(e.name) })) : DEFAULT_SOURCES;
  let targets = [];
  let targetsFrom = null;
  if (tgtT) {
    targetsFrom = tgtT[0];
    targets = asList(tgtT[1]).map((e) => {
      const m = /^([^:]+):/.exec(e.name);
      return { id: e.val, group: m ? m[1].trim() : 'Targets', label: e.name, type: 'range' }; // limits unknown
    });
  } else if (Array.isArray(names?.targets) && names.targets.length) {
    targetsFrom = 'local names file';
    // plain on/off targets have a known range; everything else stays unclamped
    targets = names.targets.map((t) => ({
      id: t.id, group: t.group, label: `${t.group} ${t.name}`,
      ...(t.name === 'ON/OFF' || t.name === 'TUNER SW' ? { type: 'bool' } : { type: 'range' }),
    }));
  }

  return {
    found, slots, suffixOf, mapped, keyOf, allKeys, extras,
    sourceTable: srcT?.[0] ?? 'built-in (Parameter Guide order)', targetTable: targetsFrom,
    allTableNames: Object.keys(defs),
    registryInput: { sources, targets },
    describeTables: () => tables.map(([name, v]) => ({
      name,
      shape: Array.isArray(v) ? `array(${v.length})` : typeof v === 'object' ? `object(${Object.keys(v).length})` : typeof v,
      sample: Array.isArray(v) ? v.slice(0, 3) : Object.keys(v ?? {}).slice(0, 5),
    })),
  };
}
