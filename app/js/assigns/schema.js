// Fixed metadata for the assign editor.
// Items marked CONFIRM must be checked against the GT-1 Parameter Guide / extracted tables.

export const SLOT_COUNT = 6; // GT-1: ASSIGN 1-6

// The seven controllers an assign can use, in the order the GT-1 Parameter Guide lists them.
// The id is the raw value the unit stores. CONFIRM on your unit: the open diagnostics showed
// source 1 together with trigger 5, which fits CTL1 / "CTL1 PDL" in this order.
export const DEFAULT_SOURCES = [
  { id: 0, label: 'EXP1 (pedal)', kind: 'pedal' },
  { id: 1, label: 'CTL1 (button)', kind: 'button' },
  { id: 2, label: 'EXP2 (external pedal)', kind: 'pedal' },
  { id: 3, label: 'CTL2 (external)', kind: 'button' },
  { id: 4, label: 'CTL3 (external)', kind: 'button' },
  { id: 5, label: 'Internal pedal', kind: 'int' },
  { id: 6, label: 'Wave pedal', kind: 'wave' },
];

// Declarative field definitions; the UI is generated from this list.
// visibleFor: source kinds the field applies to (omitted = all).
export const FIELDS = [
  { key: 'source', label: 'Source', control: 'source' },
  { key: 'target', label: 'Target', control: 'target' },
  { key: 'min', label: 'Min', control: 'value' },
  { key: 'max', label: 'Max', control: 'value' },
  { key: 'mode', label: 'Button mode', control: 'select', visibleFor: ['button'],
    options: [{ value: 0, label: 'Moment' }, { value: 1, label: 'Toggle' }] }, // CONFIRM order
  // CONFIRM ranges and semantics of the active range
  { key: 'actLo', label: 'Active range start', control: 'number', min: 0, max: 127, visibleFor: ['pedal'] },
  { key: 'actHi', label: 'Active range end', control: 'number', min: 0, max: 127, visibleFor: ['pedal'] },
  // CONFIRM options and ranges of the virtual pedals
  { key: 'intTrigger', label: 'Trigger', control: 'select', visibleFor: ['int'], // CONFIRM order
    options: ['Patch change', 'EXP1 low', 'EXP1 mid', 'EXP1 high', 'EXP1 switch', 'CTL1', 'EXP2', 'CTL2', 'CTL3']
      .map((label, value) => ({ value, label })) },
  { key: 'intTime', label: 'Time', control: 'number', min: 0, max: 100, visibleFor: ['int'] },
  { key: 'intCurve', label: 'Curve', control: 'select', visibleFor: ['int'],
    options: [{ value: 0, label: 'Linear' }, { value: 1, label: 'Slow' }, { value: 2, label: 'Fast' }] }, // CONFIRM order
  { key: 'waveRate', label: 'Rate', control: 'number', min: 0, visibleFor: ['wave'] }, // above 100 = BPM note values
  { key: 'waveForm', label: 'Waveform', control: 'select', visibleFor: ['wave'],
    options: [{ value: 0, label: 'SAW' }, { value: 1, label: 'TRI' }, { value: 2, label: 'SINE' }] }, // CONFIRM order
];

export function createEmptySlot() {
  return {
    enabled: false, source: null, target: null, min: null, max: null,
    mode: 0, actLo: 0, actHi: 127,
    intTrigger: 0, intTime: 0, intCurve: 0, waveRate: 0, waveForm: 0,
  };
}

export const isFreeSlot = (s) => !s.enabled && s.target == null;
