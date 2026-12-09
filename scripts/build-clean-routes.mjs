import { mkdir, readFile, writeFile } from 'node:fs/promises';

const routes = {
  avtotovary: ['index.html', 'Автотовары в Пскове'],
  sto: ['index.html', 'СТО в Пскове'],
  avtomoyka: ['index.html', 'Автомойка в Пскове'],
  reviews: ['index.html', 'Отзывы'],
  contacts: ['index.html', 'Наши адреса'],
  about: ['about.html'],
  verification: ['verification.html'],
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

const about = await readFile(new URL('../about.html', import.meta.url), 'utf8');
const home = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const faq = home.match(/<dialog class="oil-dialog faq-dialog"[\s\S]*?<\/dialog>/)?.[0];
if (!faq) throw new Error('Missing FAQ content');
const labels = new Map([['oils','Автотовары'],['sto','СТО'],['wash','Автомойка']]);
const groups = [...faq.matchAll(/<div class="faq-list" data-faq-direction="([^"]+)"[^>]*>([\s\S]*?)<\/div>/g)];
if (groups.length !== labels.size) throw new Error('Missing FAQ section');
const companyQuestions = about.match(/<div class="faq-list">([\s\S]*?)<\/div>/)?.[1];
if (!companyQuestions) throw new Error('Missing company FAQ');
const faqBody = groups.map(([, direction, questions]) =>
  '<section class="faq-page-section"><h2>' + labels.get(direction) + '</h2><div class="faq-list">' + questions + '</div></section>'
).join('\n') + '<section class="faq-page-section"><h2>О компании</h2><div class="faq-list">' + companyQuestions.replaceAll('href="./about.html#company-details"','href="./rekvizity/"').replaceAll('href="#company-details"','href="./rekvizity/"') + '</div></section>';
const faqPage = about.replace('<head>', '<head><base href="../">')
  .replace(/<title>[^<]+<\/title>/, '<title>Частые вопросы — Мотор</title>')
  .replace(/<meta name="description" content="[^"]*">/, '<meta name="description" content="Ответы на вопросы об автотоварах, СТО и автомойке «Мотор» в Пскове.">')
  .replace(/<main\b[\s\S]*?<\/main>/, '<main class="wrap faq-page"><h1>Частые вопросы</h1>' + faqBody + '</main>')
  .replace(/<dialog class="oil-dialog faq-dialog"[\s\S]*?<\/dialog>/, '')
  .replace('href="./about/" aria-current="page"', 'href="./about/"')
  .replace('class="faq-trigger" href="./faq/"', 'class="faq-trigger" href="./faq/" aria-current="page"');
const faqFolder = new URL('../faq/', import.meta.url);
await mkdir(faqFolder, { recursive: true });
await writeFile(new URL('index.html', faqFolder), faqPage);
