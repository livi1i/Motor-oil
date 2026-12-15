import { directionPhones, phoneHref } from './location-phones.js';

const phoneGroups = [['oils', 'Магазин'], ['sto', 'СТО'], ['wash', 'Автомойка']];
const dialog = document.createElement('dialog');
dialog.className = 'oil-dialog shop-dialog shop-phone-dialog';
dialog.setAttribute('aria-labelledby', 'shop-store-phones-title');
dialog.innerHTML = '<form method="dialog" class="dialog-dismiss"><button class="oil-dialog-close" aria-label="Закрыть окно">×</button></form><div class="shop-dialog-content"><h2 id="shop-store-phones-title"></h2><div class="shop-phone-list"></div></div>';

export function showStorePhones(allLocations = false) {
  dialog.querySelector('h2').textContent = allLocations ? 'Телефоны «Мотор»' : 'Позвонить в магазин';
  const contacts = allLocations
    ? phoneGroups.flatMap(([group, label]) => directionPhones[group].map(([address, number]) =>
        [group === 'sto' ? address : label + ' · ' + address, number]))
    : directionPhones.oils;
  const links = contacts.map(([address, number]) => {
    const link = document.createElement('a');
    link.className = 'shop-button';
    link.href = phoneHref(number);
    const label = document.createElement('strong');
    label.textContent = address;
    const value = document.createElement('span');
    value.textContent = number;
    link.append(label, value);
    return link;
  });
  dialog.querySelector('.shop-phone-list').replaceChildren(...links);
  if (!dialog.isConnected) document.body.append(dialog);
  dialog.showModal();
}

const headerPhone = document.querySelector('.header-contact .header-phone');
headerPhone?.setAttribute('aria-label', 'Телефоны магазинов, СТО и автомойки');
headerPhone?.setAttribute('aria-haspopup', 'dialog');
headerPhone?.addEventListener('click', event => {
  event.preventDefault();
  showStorePhones(true);
});
