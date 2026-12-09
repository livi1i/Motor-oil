import { mkdir, readFile, writeFile } from 'node:fs/promises';

const routes = {
  avtotovary: ['index.html', 'Автотовары в Пскове'],
  sto: ['index.html', 'СТО в Пскове'],
  avtomoyka: ['index.html', 'Автомойка в Пскове'],
  otzyvy: ['index.html', 'Отзывы'],
  adresa: ['index.html', 'Адреса магазинов, СТО и автомойки'],
  onas: ['about.html'],
  rekvizity: ['about.html', 'Реквизиты'],
  proverka: ['verification.html'],
  politika: ['privacy.html'],
  usloviya: ['terms.html'],
  soglasie: ['consent.html'],
};

for (const [route, [source, title]] of Object.entries(routes)) {
  const original = await readFile(new URL('../' + source, import.meta.url), 'utf8');
  let html = original.replace('<head>', '<head><base href="../">');
  html = html.replace(/href="#([^"]+)"/g, 'href="./' + route + '/#$1"');
  if (title) html = html.replace(/<title>[^<]+<\/title>/, '<title>' + title + ' — Мотор</title>');
  if (route === 'rekvizity') {
    html = html.replace('</body>', '<script>requestAnimationFrame(()=>document.querySelector("#company-details")?.scrollIntoView());</script></body>');
  }
  const folder = new URL('../' + route + '/', import.meta.url);
  await mkdir(folder, { recursive: true });
  await writeFile(new URL('index.html', folder), html);
}
