// UI layer (plain DOM, no dependencies). Builds the controls from the view-model.
// Usage:
//   const dispose = mountAssignPanel(el, model, registry, { readOnly, mapped, extra });
//   mapped: Set of logical fields the unit really has (others are not shown)
//   extra:  { list(i) -> [{ key, label, size }], get(key), set(key, raw) } raw, unmapped parameters

import { buildSlotView } from './viewmodel.js';

function h(tag, attrs = {}, ...kids) {
  const el = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) {
    if (v == null || v === false) continue;
    if (k.startsWith('on')) el.addEventListener(k.slice(2).toLowerCase(), v);
    else if (v === true) el.setAttribute(k, '');
    else el.setAttribute(k, v);
  }
  for (const kid of kids.flat()) if (kid != null) el.append(kid);
  return el;
}

function option(value, label, selected) {
  const o = h('option', { value }, label);
  o.selected = selected;
  return o;
}

export function mountAssignPanel(container, model, registry, { readOnly = false, mapped = null, extra = null } = {}) {
  let expanded = null;
  container.classList.add('gt1-assigns');

  const fieldRow = (label, control) =>
    h('label', { class: 'gt1-field' }, h('span', { class: 'gt1-field__label' }, label), control);

  const numberInput = (value, onCommit, attrs = {}) => {
    const inp = h('input', { type: 'number', value: value ?? '', disabled: readOnly, ...attrs });
    inp.addEventListener('change', () => { if (inp.value !== '') onCommit(Number(inp.value)); });
    return inp;
  };

  function targetControl(f, i) {
    if (!registry.targets.length) {
      // no name table recognised: edit the raw target id
      return numberInput(f.value, (v) => model.setField(i, 'target', v), { 'aria-label': 'Target (raw id)' });
    }
    const select = h('select', { disabled: readOnly, 'aria-label': 'Target' });
    const search = h('input', { type: 'search', placeholder: 'Search targets', disabled: readOnly, 'aria-label': 'Search targets' });
    const fill = (q = '') => {
      select.replaceChildren(option('', '— none —', f.value == null));
      let any = false;
      for (const { group, targets } of registry.groups()) {
        const items = targets.filter((t) => t.label.toLowerCase().includes(q.toLowerCase()));
        if (!items.length) continue;
        any = true;
        select.append(h('optgroup', { label: group },
          items.map((t) => option(String(t.id), t.label, String(t.id) === String(f.value)))));
      }
      // a value the table does not know must stay visible, never silently change
      if (f.value != null && !registry.targetById(f.value)) select.append(option(String(f.value), `Target ${f.value}`, true));
      return any;
    };
    fill();
    search.addEventListener('input', () => fill(search.value));
    select.addEventListener('change', () => {
      const t = registry.targetById(select.value);
      model.setField(i, 'target', t ? t.id : select.value === '' ? null : Number(select.value));
    });
    return h('div', { class: 'gt1-target' }, search, select);
  }

  function valueControl(f, i) {
    const r = f.range;
    const commit = (v) => model.setField(i, f.key, Number(v));
    if (!r) return h('input', { type: 'number', disabled: true, placeholder: 'Pick a target first' });
    if (r.type === 'raw') return numberInput(f.value, commit, { 'aria-label': `${f.label} (raw)` });
    if (r.type === 'bool' || r.type === 'enum') {
      const sel = h('select', { disabled: readOnly }, r.labels.map((l, v) => option(String(v), l, v === f.value)));
      sel.addEventListener('change', () => commit(sel.value));
      return sel;
    }
    const num = h('input', { type: 'number', min: r.min, max: r.max, value: f.value ?? '', disabled: readOnly });
    const rng = h('input', { type: 'range', min: r.min, max: r.max, value: f.value ?? r.min, disabled: readOnly });
    rng.addEventListener('input', () => { num.value = rng.value; });
    num.addEventListener('input', () => { rng.value = num.value; });
    rng.addEventListener('change', () => commit(rng.value));
    num.addEventListener('change', () => commit(num.value));
    return h('div', { class: 'gt1-value' }, rng, num);
  }

  function control(f, i) {
    switch (f.control) {
      case 'source': {
        if (!registry.sources.length) {
          return numberInput(f.value, (v) => model.setField(i, 'source', v), { 'aria-label': 'Source (raw id)' });
        }
        const sel = h('select', { disabled: readOnly },
          option('', '— none —', f.value == null),
          registry.sources.map((s) => option(String(s.id), s.label, String(s.id) === String(f.value))));
        if (f.value != null && !registry.sources.some((s) => String(s.id) === String(f.value))) {
          sel.append(option(String(f.value), `Source ${f.value}`, true));
        }
        sel.addEventListener('change', () => model.setField(i, 'source', sel.value === '' ? null : Number(sel.value)));
        return sel;
      }
      case 'target': return targetControl(f, i);
      case 'value': return valueControl(f, i);
      case 'select': {
        const sel = h('select', { disabled: readOnly },
          f.options.map((o) => option(String(o.value), o.label, o.value === f.value)),
          f.options.some((o) => o.value === f.value) ? null : option(String(f.value), `Value ${f.value}`, true));
        sel.addEventListener('change', () => model.setField(i, f.key, Number(sel.value)));
        return sel;
      }
      default:
        return numberInput(f.value ?? 0, (v) => model.setField(i, f.key, v), { min: f.min, max: f.max });
    }
  }

  function extras(i) {
    const items = extra?.list(i) ?? [];
    if (!items.length) return null;
    return h('details', { class: 'gt1-extra' },
      h('summary', {}, `Other parameters (${items.length})`),
      items.map((it) => fieldRow(it.label,
        numberInput(extra.get(it.key), (v) => extra.set(it.key, v), { 'aria-label': it.key }))));
  }

  function detail(view, i) {
    let enabled = null;
    if (view.canToggle) {
      enabled = h('input', { type: 'checkbox', checked: view.enabled, disabled: readOnly });
      enabled.addEventListener('change', () => model.setField(i, 'enabled', enabled.checked));
    }
    return h('div', { class: 'gt1-detail', id: `gt1-detail-${i}` },
      enabled ? h('label', { class: 'gt1-switch' }, enabled, h('span', {}, 'Assign enabled')) : null,
      view.fields.map((f) => fieldRow(f.label, control(f, i))),
      view.warnings.map((w) => h('p', { class: 'gt1-warning', role: 'status' }, w)),
      extras(i),
      readOnly ? null : h('button', { type: 'button', class: 'gt1-clear', onClick: () => model.clearSlot(i) }, 'Clear assign'),
    );
  }

  function row(view, i) {
    const open = expanded === i;
    const head = h('button', {
      type: 'button', class: 'gt1-row__head', 'aria-expanded': String(open), 'aria-controls': `gt1-detail-${i}`,
      onClick: () => { expanded = open ? null : i; render(); },
    },
      h('span', { class: 'gt1-row__title' }, view.title),
      h('span', { class: 'gt1-row__summary' }, view.summary),
      view.warnings.length ? h('span', { class: 'gt1-row__flag', title: view.warnings.join(' ') }, '!') : null,
      view.bar
        ? h('span', { class: 'gt1-bar', 'aria-hidden': 'true' },
            h('span', { class: 'gt1-bar__fill', style: `left:${view.bar.lo}%;width:${Math.max(1, view.bar.hi - view.bar.lo)}%` }))
        : null,
    );
    return h('li', { class: `gt1-row${view.free ? ' is-free' : ''}${view.enabled ? '' : ' is-off'}` },
      head, open ? detail(view, i) : null);
  }

  function render() {
    const slots = model.slots;
    container.replaceChildren(h('ol', { class: 'gt1-list' },
      slots.map((s, i) => row(buildSlotView(s, i, registry, model.warnings(i), { mapped }), i))));
  }

  const off = model.subscribe(render);
  render();
  return () => { off(); container.replaceChildren(); };
}
