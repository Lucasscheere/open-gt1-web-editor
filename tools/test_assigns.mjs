// Run: node tools/test_assigns.mjs   (logic only; no browser needed)
import assert from 'node:assert/strict';
import { createRegistry } from '../app/js/assigns/registry.js';
import { createTslAdapter, createParamAdapter } from '../app/js/assigns/adapter.js';
import { AssignModel } from '../app/js/assigns/model.js';
import { buildSlotView } from '../app/js/assigns/viewmodel.js';
import { discoverAssigns, validateNames } from '../app/js/assigns/discover.js';

const registry = createRegistry({ targets: [
  { id: 'dly_level', group: 'Delay', label: 'Delay: level', type: 'range', min: 0, max: 100 },
  { id: 'od_sw', group: 'Overdrive', label: 'Overdrive: on/off', type: 'bool' },
] });

// ---- patch mode (FAKE keys, only to test the logic) ----
const adapter = createTslAdapter({
  slotPath: (i) => ['paramSet', `assign${i + 1}`],
  fields: { enabled: 'sw', source: 'src', target: 'tgt', min: 'lo', max: 'hi', mode: 'md' },
  codecs: { enabled: { decode: (v) => v === '01', encode: (v) => (v ? '01' : '00') } },
});
const mk = () => ({ meta: { name: 'x' }, paramSet: Object.fromEntries(
  Array.from({ length: 6 }, (_, i) => [`assign${i + 1}`,
    { sw: '00', src: null, tgt: null, lo: 0, hi: 0, md: 0, unknown: 'keep' }])) });

const patch = mk();
const model = new AssignModel(adapter, registry);
model.load(patch);
assert.deepEqual(model.toPatch(), patch);                       // faithful round-trip

model.setField(1, 'enabled', true);
model.setField(1, 'source', 0);                                   // EXP1
model.setField(1, 'target', 'dly_level');
model.setField(1, 'min', 20);
model.setField(1, 'max', 140);                                   // clamped to 100
const out = model.toPatch();
assert.equal(out.paramSet.assign2.sw, '01');
assert.equal(out.paramSet.assign2.hi, 100);
assert.equal(out.paramSet.assign2.unknown, 'keep');
assert.deepEqual(out.paramSet.assign1, patch.paramSet.assign1);  // untouched slot identical
assert.deepEqual(model.dirty, [1]);

model.setField(1, 'target', 'od_sw');                            // range resets
assert.deepEqual([model.slots[1].min, model.slots[1].max], [0, 1]);

model.setField(1, 'target', 'dly_level');
model.setField(3, 'enabled', true);
model.setField(3, 'target', 'dly_level');
assert.match(model.warnings(1)[0], /Assign 4/);                  // duplicate target

const keys = (src) => buildSlotView({ ...model.slots[1], source: src }, 1, registry).fields.map((f) => f.key);
assert.ok(keys(1).includes('mode') && !keys(1).includes('actLo'));     // CTL1
assert.ok(keys(0).includes('actLo') && !keys(0).includes('mode'));     // EXP1
assert.ok(keys(6).includes('waveRate') && !keys(6).includes('intTime')); // wave pedal
assert.equal(model.firstFreeSlot(), 0);
assert.equal(buildSlotView(model.slots[0], 0, registry).summary, 'Free');

// ---- live mode (fake port standing in for the editor's parameter access) ----
const mem = new Map();
const sent = [];
const port = { get: (a) => mem.get(a), set: (a, v) => { mem.set(a, v); sent.push([a, v]); } };
const live = new AssignModel(
  createParamAdapter({ port, addressOf: (i, k) => (['enabled', 'source', 'target', 'min', 'max'].includes(k) ? `${i}:${k}` : null) }),
  registry, { live: true });
mem.set('2:target', 'od_sw');
live.load();
assert.equal(live.slots[2].target, 'od_sw');                     // read through the port
live.setField(0, 'target', 'dly_level');
assert.deepEqual(sent.map((s) => s[0]), ['0:target', '0:min', '0:max']);  // written at once
sent.length = 0;
live.applyExternal(1, 'enabled', true);                          // change made on the unit
assert.equal(live.slots[1].enabled, true);
assert.equal(sent.length, 0);                                    // never echoed back
assert.throws(() => live.toPatch(), /load\(\)/);

// ---- discovery over a table shaped like the extracted one (FAKE key names) ----
const GT = { addr: {}, defs: {
  ASSIGN_SOURCE_LIST: ['CTL1', 'EXP SW', 'EXP1', 'INT PDL', 'WAVE PDL'],
  ASSIGN_TARGET_LIST: Array.from({ length: 12 }, (_, i) => (i < 6 ? `DELAY:param ${i}` : `REVERB:param ${i}`)),
} };
for (let n = 1; n <= 6; n++) {
  for (const sfx of ['sw', 'target', 'target_min', 'target_max', 'source', 'source_mode', 'act_range_lo', 'act_range_hi', 'weird']) {
    GT.addr[`assign${n}_${sfx}`] = [0x10, n, sfx.startsWith('target') ? 2 : 1];
  }
}
GT.addr.od_ds_drive = [0, 1, 1];
const d = discoverAssigns(GT);
assert.ok(d.found);
for (const f of ['enabled', 'target', 'min', 'max', 'source', 'mode', 'actLo', 'actHi']) assert.ok(d.mapped.has(f), f);
assert.equal(d.keyOf(2, 'min'), 'assign3_target_min');
assert.deepEqual(d.extras(0).map((e) => e.label), ['weird']);   // unmapped stays reachable
assert.equal(d.allKeys.size, 54);
assert.equal(d.sourceTable, 'ASSIGN_SOURCE_LIST');
assert.equal(d.registryInput.sources[3].kind, 'int');
assert.equal(d.registryInput.sources[2].kind, 'pedal');
assert.equal(d.registryInput.sources[0].kind, 'button');
assert.equal(d.registryInput.targets[7].group, 'REVERB');
assert.equal(discoverAssigns({ addr: { od_ds_drive: [0, 1, 1] }, defs: {} }).found, false);
assert.equal(discoverAssigns(null).found, false);

// unknown limits must never be clamped or reset (raw targets)
const rawReg = createRegistry({ targets: d.registryInput.targets, sources: d.registryInput.sources });
const mem2 = new Map([['assign1_target', 700], ['assign1_target_min', 5], ['assign1_target_max', 900]]);
const m2 = new AssignModel(createParamAdapter({ port: { get: (k) => mem2.get(k), set: (k, v) => mem2.set(k, v) },
  addressOf: (i, f) => d.keyOf(i, f) }), rawReg, { live: true });
m2.load();
m2.setField(0, 'max', 16000);
m2.setField(0, 'target', 3);
assert.equal(mem2.get('assign1_target_max'), 16000);             // not clamped
assert.equal(mem2.get('assign1_target_min'), 5);                 // not reset
assert.equal(mem2.get('assign1_target'), 3);

// ---- shape taken from a real diagnostics dump of a GT-1 import ----
const REAL = { addr: {}, defs: {
  QUICK_SETTING_WRITE_SOURCE_GT100: [{ name: 'PREAMP A', val: 0 }, { name: 'PREAMP B', val: 1 }, { name: 'OD/DS', val: 2 }],
} };
for (let n = 1; n <= 6; n++) {
  for (const sfx of ['on_off', 'target', 'target_min', 'target_max', 'source', 'source_mode', 'act_range_lo',
    'act_range_hi', 'int_pdl_trigger', 'int_pdl_time', 'int_pdl_curve', 'wave_rate', 'waveform']) REAL.addr[`assign${n}_${sfx}`] = [0x10, n, 1];
}
const names = { targets: [
  { id: 0, group: 'FX1', name: 'ON/OFF' }, { id: 1, group: 'FX1', name: 'TYPE' },
  { id: 2, group: 'OD/DS', name: 'ON/OFF' }, { id: 3, group: 'PREAMP', name: 'GAIN' },
] };
const r1 = discoverAssigns(REAL);                                  // no local names file
for (const f of ['enabled', 'source', 'mode', 'target', 'min', 'max', 'actLo', 'actHi',
  'intTrigger', 'intTime', 'intCurve', 'waveRate', 'waveForm']) assert.ok(r1.mapped.has(f), `unmapped: ${f}`);
assert.equal(r1.extras(0).length, 0);                              // nothing left over
assert.equal(r1.keyOf(0, 'intTrigger'), 'assign1_int_pdl_trigger');
assert.equal(r1.targetTable, null);                                // QUICK_SETTING table must NOT be used
assert.equal(r1.registryInput.targets.length, 0);
assert.equal(r1.registryInput.sources.length, 7);                  // built-in controllers
const regReal = createRegistry(r1.registryInput);
assert.equal(regReal.sourceById(1).label, 'CTL1 (button)');
assert.equal(regReal.sourceKind(1), 'button');
assert.equal(regReal.sourceKind(5), 'int');
assert.equal(regReal.sourceKind(6), 'wave');
assert.equal(regReal.sourceKind(0), 'pedal');

const r2 = discoverAssigns(REAL, names);                           // with the local names file
assert.equal(r2.registryInput.targets.length, 4);
const regN = createRegistry(r2.registryInput);
assert.equal(regN.targetById(2).label, 'OD/DS ON/OFF');
assert.deepEqual(regN.rangeFor(2), { type: 'bool', min: 0, max: 1, labels: ['Off', 'On'] });
assert.equal(regN.rangeFor(3).type, 'raw');                        // GAIN: limits unknown, never clamped
assert.ok(validateNames(names));
assert.ok(!validateNames(null) && !validateNames({}) && !validateNames({ targets: [] }));
assert.ok(!validateNames({ targets: [{ id: '1', group: 'A', name: 'B' }] }));   // id must be a number
console.log('All tests passed.');
