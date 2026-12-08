// Wires the assign editor into the app: a button + dialog, live over the editor's own
// parameter access (state.patch + changeParam), following changes made on the unit.
// app.js passes everything in `api`, so this file never touches app internals.

import { createRegistry } from './registry.js';
import { createParamAdapter } from './adapter.js';
import { AssignModel } from './model.js';
import { mountAssignPanel } from './panel.js';
import { discoverAssigns, validateNames } from './discover.js';

// Optional assign target names. They are Roland's wording, so they are never part of this repo
// or of the published site: the user loads their own file once, and it stays in THIS browser
// (localStorage). Locally, app/data/assign-names.json (git-ignored) is also picked up.
// Without names, targets are shown as raw numbers.
const NAMES_KEY = 'gt1-assign-names';

async function loadNames() {
  try {
    const saved = JSON.parse(localStorage.getItem(NAMES_KEY) ?? 'null');
    if (validateNames(saved)) return saved;
  } catch { /* fall through */ }
  try {
    const r = await fetch('data/assign-names.json', { cache: 'no-store' });
    const json = r.ok ? await r.json() : null;
    return validateNames(json) ? json : null;
  } catch { return null; }
}

const text = (tag, cls, msg) => { const n = document.createElement(tag); if (cls) n.className = cls; n.textContent = msg; return n; };

// api: { patch() -> Patch|null, defs() -> GT table, change(key, raw), toast(msg, isError) }
export function initAssigns({ button, dialog, host, copyButton, closeButton, namesButton, namesInput, api }) {
  let model = null, dispose = null, info = null, raf = 0, names = null;

  function diagnostics() {
    const p = api.patch();
    const values = {};
    if (info) for (const key of info.allKeys) if (p && key in p.values) values[key] = p.values[key];
    return {
      found: !!info?.found,
      mapping: Object.fromEntries(Object.entries(info?.suffixOf ?? {}).map(([f, sfx]) => [f, `assign<N>_${sfx}`])),
      keysSlot1: info?.slots?.[0] ?? {},
      unmappedSuffixes: info ? info.extras(0).map((e) => e.label) : [],
      sourceTable: info?.sourceTable ?? null,
      targetTable: info?.targetTable ?? null,
      localNamesFile: !!names,
      namesInBrowser: (() => { try { return !!localStorage.getItem(NAMES_KEY); } catch { return false; } })(),
      allTableNames: info?.allTableNames ?? [],
      tables: info?.describeTables() ?? [],
      currentValues: values,
    };
  }

  function showDiagnostics() {
    const det = document.createElement('details');
    det.className = 'gt1-diag';
    det.append(text('summary', '', 'Diagnostics'), text('pre', 'log', JSON.stringify(diagnostics(), null, 2)));
    host.append(det);
  }

  async function open() {
    dispose?.(); dispose = null; model = null;
    host.replaceChildren();
    names = await loadNames();
    info = discoverAssigns(api.defs(), names);
    if (!info.found) {
      host.append(text('p', 'muted', 'No assign parameters were found in the current parameter table. ' +
        'In demo mode this is expected; with real data, use “Re-import Roland data” and try again.'));
    } else if (!api.patch()) {
      host.append(text('p', 'muted', 'Pick a patch first (or connect the GT-1).'));
    } else {
      const registry = createRegistry(info.registryInput);
      const port = {
        get: (key) => { const p = api.patch(); return p && key in p.values ? p.values[key] : undefined; },
        set: (key, raw) => api.change(key, raw),
      };
      const adapter = createParamAdapter({
        port,
        addressOf: (i, field) => info.keyOf(i, field),
        codecs: { enabled: { decode: (v) => !!v, encode: (v) => (v ? 1 : 0) } },
      });
      model = new AssignModel(adapter, registry, { live: true, onError: (e) => api.toast(e.message, true) });
      model.load();
      const panel = document.createElement('div');
      host.append(panel);
      dispose = mountAssignPanel(panel, model, registry, {
        mapped: info.mapped,
        extra: { list: (i) => info.extras(i), get: (k) => port.get(k), set: (k, v) => port.set(k, v) },
      });
      if (!info.mapped.has('target') || !info.mapped.has('source')) {
        host.prepend(text('p', 'gt1-warning', 'Some assign fields could not be recognised by name; they appear under “Other parameters”. Use Copy diagnostics and send the result.'));
      }
    }
    showDiagnostics();
    if (typeof dialog.showModal === 'function') dialog.showModal(); else dialog.setAttribute('open', '');
  }

  button.addEventListener('click', () => open().catch((e) => { console.error(e); api.toast(`Assigns: ${e.message}`, true); }));
  closeButton.addEventListener('click', () => dialog.close());
  dialog.addEventListener('close', () => { dispose?.(); dispose = null; model = null; });
  copyButton.addEventListener('click', async () => {
    const out = JSON.stringify(diagnostics(), null, 2);
    try { await navigator.clipboard.writeText(out); api.toast('Diagnostics copied'); }
    catch { api.toast('Could not copy; open “Diagnostics” and copy the text', true); }
  });

  // "Load names…": pick the JSON once; it is kept in this browser only
  namesButton?.addEventListener('click', () => namesInput.click());
  namesInput?.addEventListener('change', async () => {
    const file = namesInput.files?.[0];
    namesInput.value = '';
    if (!file) return;
    try {
      const json = JSON.parse(await file.text());
      if (!validateNames(json)) throw new Error('not an assign names file');
      localStorage.setItem(NAMES_KEY, JSON.stringify({ targets: json.targets }));
      api.toast(`Loaded ${json.targets.length} target names`);
      await open();
    } catch (e) { api.toast(`Could not load names: ${e.message}`, true); }
  });

  const isOpen = () => dialog.hasAttribute('open') && model;
  return {
    // a different patch is on screen
    onPatchChanged() { if (isOpen()) model.refresh(); },
    // parameters changed by the unit itself (pedal, knob, assign movement)
    onKeysChanged(keys) {
      if (!isOpen() || !keys.some((k) => info.allKeys.has(k))) return;
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => model?.refresh());
    },
  };
}
