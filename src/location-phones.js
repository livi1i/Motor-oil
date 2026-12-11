export const kiselevaPhone = '+7 (953) 243-32-32';

export const directionPhones = {
  oils: [
    ['Леона Поземского, 9', '+7 (953) 243-90-09'],
    ['Киселёва, 16', kiselevaPhone]
  ],
  sto: [
    ['СТО · Инженерная улица, 102', '+7 (953) 243-74-74'],
    ['СТО · Советская улица, 21в', '+7 (953) 243-38-38']
  ],
  wash: [['Инженерная улица, 102', '+7 (921) 002-77-79']]
};

export const phoneHref = number => 'tel:+' + number.replace(/\D/g, '');

export function locationPhone(location) {
  return directionPhones[location.type]?.find(([address]) =>
    location.address.endsWith(address.replace(/^СТО · /, ''))
  )?.[1];
}
