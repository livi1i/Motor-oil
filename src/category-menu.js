export function mountCategoryMenu(select, labelId) {
  const root = document.createElement('div');
  root.className = 'category-menu';
  const trigger = document.createElement('button');
  trigger.type = 'button';
  trigger.className = 'category-menu-trigger';
  trigger.id = select.id + '-trigger';
  trigger.setAttribute('aria-labelledby', labelId + ' ' + trigger.id);
  trigger.setAttribute('aria-expanded', 'false');

  const options = document.createElement('div');
  options.className = 'category-menu-options';
  options.id = select.id + '-options';
  options.hidden = true;
  options.setAttribute('role', 'group');
  options.setAttribute('aria-labelledby', labelId);
  trigger.setAttribute('aria-controls', options.id);

  function close(restoreFocus = false) {
    options.hidden = true;
    trigger.setAttribute('aria-expanded', 'false');
    if (restoreFocus) trigger.focus();
  }

  let entries = [];
  function makeEntry(option) {
    const entry = document.createElement('button');
    entry.type = 'button';
    entry.textContent = option.text;
    entry.addEventListener('click', () => {
      select.value = option.value;
      sync();
      close(true);
      select.dispatchEvent(new Event('change', { bubbles: true }));
    });
    return { option, entry };
  }

  function sync() {
    const currentOptions = Array.from(select.options);
    if (currentOptions.length !== entries.length || currentOptions.some((option, i) => option !== entries[i].option)) {
      close();
      entries = currentOptions.map(makeEntry);
      options.replaceChildren(...entries.map(({ entry }) => entry));
    }
    trigger.disabled = select.disabled;
    if (trigger.disabled) close();
    trigger.textContent = select.selectedOptions[0]?.text ?? '';
    for (const { option, entry } of entries) {
      entry.hidden = option.hidden;
      entry.setAttribute('aria-pressed', String(option.selected));
    }
  }

  trigger.addEventListener('click', () => {
    if (!options.hidden) return close();
    options.hidden = false;
    trigger.setAttribute('aria-expanded', 'true');
    entries.find(({ option }) => option.selected)?.entry.focus();
  });
  root.addEventListener('keydown', event => {
    if (options.hidden) return;
    if (event.key === 'Escape') {
      event.preventDefault();
      close(true);
    }
    const step = event.key === 'ArrowDown' ? 1 : event.key === 'ArrowUp' ? -1 : 0;
    if (step) {
      event.preventDefault();
      const visible = entries.filter(({ entry }) => !entry.hidden);
      const index = visible.findIndex(({ entry }) => entry === document.activeElement);
      if (visible.length) visible[(index + step + visible.length) % visible.length].entry.focus();
    }
  });
  root.addEventListener('focusout', event => {
    if (!root.contains(event.relatedTarget)) close();
  });
  document.addEventListener('pointerdown', event => {
    if (!root.contains(event.target)) close();
  });

  root.append(trigger, options);
  select.after(root);
  select.hidden = true;
  const label = document.getElementById(labelId);
  if (label instanceof HTMLLabelElement) label.htmlFor = trigger.id;
  sync();
  return sync;
}
