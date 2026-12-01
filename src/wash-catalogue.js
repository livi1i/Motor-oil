import { mountCategoryMenu } from './category-menu.js';
import { washPrices } from './wash-prices.js';

const motion = matchMedia('(prefers-reduced-motion: reduce)');
const photoRoot = './assets/images/wash-services/';
const currency = new Intl.NumberFormat('ru-RU', {
  style: 'currency', currency: 'RUB', maximumFractionDigits: 0,
});

function image(className) {
  const photo = document.createElement('img');
  photo.className = className;
  photo.alt = '';
  photo.loading = 'lazy';
  photo.decoding = 'async';
  return photo;
}

function serviceMedia(id) {
  const media = document.createElement('div');
  media.className = 'wash-card-media';
  const photo = image('wash-vehicle-photo');
  photo.width = 560;
  photo.height = 280;
  photo.addEventListener('error', () => { photo.hidden = true; });
  media.append(photo);
  return {
    media,
    setClass(column) {
      const path = photoRoot + 'class-' + (column + 1) + '-service-' + id + '.webp';
      if (photo.getAttribute('src') === path) return;
      photo.hidden = false;
      photo.src = path;
    },
  };
}

export function mountWashCatalogue() {
  const grid = document.querySelector('#wash-grid');
  if (grid.children.length) return;
  const vehicle = document.querySelector('#wash-class');
  const group = document.querySelector('#wash-group');
  const results = document.querySelector('#wash-results');
  const dialog = document.querySelector('#wash-dialog');
  const groupLabel = group.labels[0];
  groupLabel.id = 'wash-group-label';
  mountCategoryMenu(group, groupLabel.id);

  let opener;
  dialog.addEventListener('close', () => opener?.focus({ preventScroll: true }));
  dialog.addEventListener('click', event => {
    if (event.target !== dialog) return;
    const box = dialog.getBoundingClientRect();
    if (event.clientX < box.left || event.clientX > box.right ||
        event.clientY < box.top || event.clientY > box.bottom) dialog.close();
  });

  const sections = new Map();
  for (const option of group.options) {
    if (!option.value) continue;
    const section = document.createElement('section');
    const title = document.createElement('h3');
    title.id = 'wash-section-' + option.value;
    title.className = 'wash-section-title';
    title.textContent = option.text;
    section.setAttribute('aria-labelledby', title.id);
    const items = document.createElement('div');
    items.className = 'wash-grid';
    section.append(title, items);
    grid.append(section);
    sections.set(option.value, { section, items });
  }

  const cards = washPrices.map(([id, category, name, ...prices]) => {
    const card = document.createElement('article');
    card.className = 'wash-card';
    const visual = serviceMedia(id);
    const button = document.createElement('button');
    button.type = 'button';
    button.className = 'wash-card-button';
    button.setAttribute('aria-haspopup', 'dialog');
    const heading = document.createElement('h3');
    heading.textContent = name;
    const price = document.createElement('strong');
    const summary = document.createElement('div');
    summary.className = 'wash-card-summary';
    const action = document.createElement('span');
    action.className = 'wash-card-action';
    action.textContent = 'Нажмите, чтобы выбрать услугу';
    summary.append(price, action);
    button.append(visual.media, heading, summary);
    card.append(button);

    button.addEventListener('click', () => {
      const choice = vehicle.querySelector('input:checked');
      const detail = serviceMedia(id);
      detail.setClass(Number(choice.value));
      dialog.querySelector('.wash-dialog-media').replaceChildren(detail.media);
      dialog.querySelector('.wash-dialog-class').textContent = choice.labels[0].textContent.trim();
      dialog.querySelector('h2').textContent = name;
      dialog.querySelector('.wash-dialog-price').textContent = price.textContent;
      opener = button;
      dialog.showModal();
    });
    sections.get(category).items.append(card);
    return { card, visual, category, price, prices };
  });

  function render() {
    const priceColumn = Number(vehicle.querySelector('input:checked').value);
    for (const [category, { section }] of sections) {
      section.hidden = Boolean(group.value && group.value !== category);
    }
    let count = 0;
    for (const { card, visual, category, price, prices } of cards) {
      if (sections.get(category).section.hidden) continue;
      visual.setClass(priceColumn);
      price.textContent = currency.format(prices[priceColumn]);
      if (!motion.matches && count < 8) {
        card.animate(
          [{ opacity: 0.45, translate: '0 8px' }, { opacity: 1, translate: '0 0' }],
          { duration: 280, delay: count * 28, easing: 'ease-out' },
        );
      }
      count++;
    }
    results.textContent = 'Услуг в разделе: ' + count;
  }
  vehicle.addEventListener('change', render);
  group.addEventListener('change', render);
  render();
}
