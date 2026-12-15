import { catalogueAction, deliveryAvailable, deliveryStock, requestProductDelivery, trackProduct } from './shop.js?v=all-header-phones-1';
import { mountCategoryMenu } from './category-menu.js';
import { bindVkInquiry } from './vk-inquiry.js';
export const normalizeOil=value=>String(value??'').toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/\s+/g,' ').trim();
const compactSearch = value => normalizeOil(value).replace(/[^\p{L}\p{N}]+/gu, '');
const catalogGroup = item => item.catalog_group || (item.category === 'Трансмиссионная жидкость' ? 'Трансмиссионные масла и жидкости' : 'Моторные масла');
const volumeLabel = liters => liters == null ? '' : liters < 1 ? Math.round(liters * 1000) + ' мл' : new Intl.NumberFormat('ru-RU').format(liters) + ' л';
export function productDisplayName(item) {
  const original = String(item.name ?? '');
  let name = original;
  if (item.sku) {
    const sku = String(item.sku).trim();
    if (sku) {
      const escaped = sku.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      name = name.replace(new RegExp('(^|[^\\p{L}\\p{N}])' + escaped + '(?=$|[^\\p{L}\\p{N}])', 'giu'), '$1');
    }
  }
  if (item.volume_liters != null) {
    name = name.replace(/(^|[\s(])([0-9]+(?:[.,][0-9]+)?)\s*(мл|ml|л(?:итр(?:а|ов)?)?|l)(?![\p{L}\p{N}])/giu, (match, prefix, number, unit) => {
      const liters = Number(number.replace(',', '.')) / (/^(мл|ml)$/i.test(unit) ? 1000 : 1);
      return Math.abs(liters - Number(item.volume_liters)) < 0.00001 ? prefix : match;
    });
  }
  if (item.catalog_group) {
    // The stock report has no SKU column. Strip only recognizable catalogue codes.
    const looksLikeCode = token => /^(?:\d{5,}|(?=[A-Z0-9./-]*\d)(?=[A-Z0-9./-]*[A-Z])[A-Z0-9]+(?:[./-][A-Z0-9]+)*)$/i.test(token)
      && !/^(?:\d(?:TON|T)|[0-9]{1,2}W-?[0-9]{2,3}|G\d{2}|DOT\d|GL-?\d|[A-Z]\d|[A-Z]\d{2}[A-Z]?|[A-Z]+-?\d{1,2})$/i.test(token);
    name = name.replace(/\s*\(([^()]+)\)/g, (match, contents) => {
      const codes = contents.split(/\s*,\s*/);
      return codes.every(code => /^(?:LX|LAK?|OX|OC|KL|KX|KC|HX|WK|HU|W)\s*\d[\dA-Z/.-]*(?:\s+[A-Z]{1,2})?$/i.test(code.trim())) ? '' : match;
    });
    const isOilSeries = token => /^(?:3000|5000|5100|6100|7100|8100|9000)$/.test(token);
    name = name.replace(/^\s*((?:IF|LF|OF|HU|CN|AN|AG|GB|OX|LX|LAK?|OC|KL|KX|KC)\s+\d[\d./-]*(?:\s+[A-Z]{1,2}(?=\s))?|\d{3,}-\d{2,}|\d{4}|\d(?:\s+\d{2,3}){3}|[^\s]+)(?=\s)/i, (match, token) =>
      /\s/.test(token) || (/^\d{4}$/.test(token) && !isOilSeries(token)) || /^\d{3,}-\d{2,}$/.test(token) || looksLikeCode(token) ? '' : match);
    const brand = String(item.brand ?? '').trim();
    if (brand && name.trimStart().toLowerCase().startsWith(brand.toLowerCase()+' ')) {
      const start = name.toLowerCase().indexOf(brand.toLowerCase()) + brand.length;
      name = name.slice(0, start) + name.slice(start).replace(/^\s+(\S+)(?=\s)/, (match, token) => looksLikeCode(token) ? '' : match);
    }
  }
  const displayName = name.replace(/\(\s*\)/g, '').replace(/\s+([.])/g, '$1').replace(/\s+\/(?!\s)/g, ' / ').replace(/\s+/g, ' ').replace(/^[\s.,;·]+|[\s,;·]+$/g, '').trim() || original;
  return displayName.replace(/^\p{Ll}/u, letter => letter.toLocaleUpperCase('ru'));
}
export function filterOils(items,{query='',brand='',volume='',sae='',category='',vehicleMake=''}={}){const words=normalizeOil(query).split(' ').filter(Boolean);return items.filter(item=>(!category||catalogGroup(item)===category)&&(!vehicleMake||item.vehicle_makes?.includes(vehicleMake))&&(!brand||item.brand===brand)&&(!volume||item.volume_liters!==null&&String(item.volume_liters)===String(volume))&&(!sae||item.sae===sae)&&words.every(word=>{
 const label=[item.brand,item.name,item.sku,item.sae,item.volume_liters,catalogGroup(item),...(item.vehicle_makes||[])].filter(x=>x!=null).join(' ');
 const folded=compactSearch(word);
 return normalizeOil(label).includes(word)||Boolean(folded&&compactSearch(label).includes(folded));
}));}
export function oilRequest(item,values={}){const lines=[(item?.catalog_group || item?.category) ? 'Здравствуйте! Хочу уточнить товар для автомобиля.' : 'Здравствуйте! Хочу уточнить масло для автомобиля.'];if(item)lines.push('Интересует: '+[item.brand,item.name,item.sae,volumeLabel(item.volume_liters)].filter(Boolean).join(' ')+'.');if(values.car?.trim())lines.push('Автомобиль: '+values.car.trim());if(values.year?.trim())lines.push('Год: '+values.year.trim());if(values.engine?.trim())lines.push('Двигатель: '+values.engine.trim());if(values.question?.trim())lines.push('Вопрос: '+values.question.trim());lines.push('Прошу уточнить подходящие характеристики, упаковку, актуальную цену и наличие.');return lines.join('\n');}
const money=value=>value===null||value===undefined?'Уточнить цену':new Intl.NumberFormat('ru-RU').format(value)+' ₽';
function el(tag,className,text){const node=document.createElement(tag);if(className)node.className=className;if(text!==undefined)node.textContent=text;return node;}

function frameGridPhoto(image, frame) {
  if (!frame?.canvas || !frame?.bounds) return;
  const [width, height] = frame.canvas;
  const [left, top, right, bottom] = frame.bounds;
  const visibleWidth = right - left;
  const visibleHeight = bottom - top;
  if (!(width > 0 && height > 0 && visibleWidth > 0 && visibleHeight > 0)) return;

  image.dataset.gridFramed = '';
  image.style.setProperty('--oil-visible-aspect', visibleWidth / visibleHeight);
  image.style.setProperty('--oil-canvas-height-scale', height / visibleHeight);
  image.style.setProperty('--oil-shift-x', `${-50 * (left + right) / width}%`);
  image.style.setProperty('--oil-shift-y', `${-50 * (top + bottom) / height}%`);
}

export async function mountOilCatalogue({openShops=()=>{}}={}){
 const grid=document.querySelector('#oil-grid'),result=document.querySelector('#oil-results'),empty=document.querySelector('#oil-empty'),more=document.querySelector('#oil-more'),reset=document.querySelector('#oil-reset');
 const noResults = document.querySelector('#oil-no-results');
 const query=document.querySelector('#oil-search'),brand=document.querySelector('#oil-brand'),volume=document.querySelector('#oil-volume'),sae=document.querySelector('#oil-sae'),dialog=document.querySelector('#oil-dialog');let entries={},items=[],shown=12,selected=null,opener=null;
 const entranceObserver=typeof IntersectionObserver==='function'?new IntersectionObserver((entries,observer)=>{
  if(grid.dataset.oilEntrance!=='pending'||!entries.some(entry=>entry.isIntersecting))return;
  grid.dataset.oilEntrance='playing';
  observer.disconnect();
 }):null;
 const category=document.querySelector('#product-category');
 const vehicleSection=document.querySelector('#filter-vehicle-section');
 const vehicleButtons=document.querySelector('#filter-vehicle-makes');
 let vehicleMake='';
 let syncCategoryMenu;
 function syncVehicleFilters() {
   vehicleSection.hidden=category.value!=='Фильтры';
   vehicleButtons.replaceChildren();
   if(vehicleSection.hidden)return;
   const makes=[...new Set(items.filter(item=>catalogGroup(item)==='Фильтры').flatMap(item=>item.vehicle_makes||[]))]
     .sort((a,b)=>a.localeCompare(b,'ru'));
   for(const make of ['',...makes]){
     const button=el('button','filter-vehicle-chip',make||'Все марки');
     button.type='button';
     button.dataset.make=make;
     button.setAttribute('aria-pressed',String(make===vehicleMake));
     vehicleButtons.append(button);
   }
 }
 vehicleButtons.addEventListener('click',event=>{
   const button=event.target.closest('button[data-make]');
   if(!button)return;
   vehicleMake=button.dataset.make;
   for(const choice of vehicleButtons.children)choice.setAttribute('aria-pressed',String(choice===button));
   changed();
 });
 const oilCategories = new Set(['Моторные масла', 'Трансмиссионные масла и жидкости']);
 const volumeCategories = new Set([...oilCategories, 'Автохимия и уход', 'Технические жидкости']);
 const categoryFilters = [
   { control: brand, key: 'brand', format: String, valid: value => Boolean(value?.trim()) },
   { control: volume, key: 'volume_liters', format: volumeLabel, categories: volumeCategories,
     valid: value => Number.isFinite(value) && value > 0 },
   { control: sae, key: 'sae', format: String, categories: oilCategories,
     valid: value => /^(?:0|5|10|15|20|25|70|75|80|85)W-(?:8|12|16|20|30|40|50|60|75|80|85|90|110|140|190|250)$/.test(value) },
 ];
 const filterMenus = new Map(categoryFilters.map(({ control }) => [control, mountCategoryMenu(control, control.id + '-label')]));
 function syncCategoryFilters() {
   const products = category.value ? items.filter(item => catalogGroup(item) === category.value) : [];
   for (const { control, key, format, categories, valid } of categoryFilters) {
     const values = !categories || categories.has(category.value)
       ? [...new Set(products.map(item => item[key]).filter(valid))]
       : [];
     values.sort((a, b) => key === 'volume_liters' ? a - b : a.localeCompare(b, 'ru'));
     control.replaceChildren(control.options[0]);
     for (const value of values) {
       const option = el('option', '', format(value));
       option.value = value;
       control.append(option);
     }
     control.value = '';
     control.disabled = values.length === 0;
     control.closest('label').hidden = control.disabled;
     filterMenus.get(control)();
   }
 }
 const filters=()=>({query:query.value,brand:brand.value,volume:volume.value,sae:sae.value,category:category.value,vehicleMake});
 function photo(item, className) {
   if (!item.image?.path) return el('span', 'oil-no-photo', 'Изображение уточняется');
   const image = el('img', className);
   image.src = item.image.path;
   image.alt = [item.brand, productDisplayName(item), item.sae].filter(Boolean).join(' ');
   image.loading = 'lazy';
   image.decoding = 'async';
   image.dataset.backgroundMode = item.image.background_mode || 'original';
   if (className === 'oil-card-image') frameGridPhoto(image, item.image.grid_frame);
   if (item.image.mask_path) {
     image.classList.add('oil-image-silhouette', 'oil-image-masked');
     image.style.maskImage = 'url("' + new URL(item.image.mask_path, document.baseURI).href + '")';
   }
   if (item.image.clip_polygon) {
     image.classList.add('oil-image-silhouette');
     image.style.clipPath = 'polygon(' + item.image.clip_polygon.map(([x, y]) => x + '% ' + y + '%').join(',') + ')';
   }
   return image;
 }
 const orderDeliveryButton=document.querySelector('#oil-order-delivery');
 orderDeliveryButton.addEventListener('click',()=>{
  if(!selected||!deliveryAvailable(selected,entries))return;
  const item=selected;
  dialog.close();
  requestProductDelivery(item, productDisplayName(item));
 });
 function openItem(item,button){selected=item;opener=button;orderDeliveryButton.hidden=!deliveryAvailable(item,entries);const target=document.querySelector('#oil-detail');target.replaceChildren();const media=el('div','oil-detail-media');media.append(photo(item,'oil-detail-image'));const text=el('div','oil-detail-copy');text.append(el('p','oil-detail-brand',item.brand));const title=el('h2','',productDisplayName(item));title.id='oil-dialog-title';text.append(title);const specs=el('p','oil-detail-spec',[item.sae,volumeLabel(item.volume_liters)].filter(Boolean).join(' · '));text.append(specs,el('p','oil-detail-price',money(item.price_rub)+(item.sale_unit==='л'&&item.price_rub!=null?' / л':item.sale_unit==='см'&&item.price_rub!=null?' / ед. учёта':'')));const reportDate=item.inventory_price_source?.date;if(reportDate && item.price_rub != null)text.append(el('p','oil-price-date','Цена по отчёту от '+reportDate.split('-').reverse().join('.')+' · магазин на ул. Киселёва'));else if(item.price_valid_from)text.append(el('p','oil-price-date','Цена указана с '+item.price_valid_from.split('-').reverse().join('.')+'.')); if(item.image?.required_caption)text.append(el('p','oil-photo-note',item.image.required_caption));const overview=el('div','oil-detail-overview');overview.append(media,text);target.append(overview);trackProduct();document.querySelector('#oil-question').value='';document.querySelector('#oil-request-result').hidden=true;dialog.showModal();}
 function render(enter=false){
  entranceObserver?.disconnect();
  delete grid.dataset.oilEntrance;
  const found=filterOils(items,filters());
  grid.replaceChildren();
  for(const [index,item] of found.slice(0,shown).entries()){
   const article=el('article','oil-card');
   article.dataset.oilId=item.id;
   if(enter)article.style.setProperty('--oil-enter-delay',index*36+'ms');
   const button=el('button','oil-card-open');button.type='button';button.setAttribute('aria-label',[item.brand,productDisplayName(item),item.sae,volumeLabel(item.volume_liters),item.price_rub>0?money(item.price_rub):null].filter(Boolean).join(', '));const media=el('div','oil-card-media');media.append(photo(item,'oil-card-image'));const body=el('div','oil-card-body');if(item.brand&&!item.catalog_group)body.append(el('span','oil-card-brand',item.brand));body.append(el('h3','oil-card-name',productDisplayName(item)),el('span','oil-card-spec',[item.sae,volumeLabel(item.volume_liters)].filter(Boolean).join(' · ')));if(item.image?.required_caption)body.append(el('span','oil-photo-note',item.image.required_caption));const bottom=el('div','oil-card-bottom');const price=el('div','oil-card-price-slot');if(item.price_rub>0)price.append(el('strong','oil-card-price',money(item.price_rub)+(item.sale_unit==='л'?' / л':item.sale_unit==='см'?' / ед. учёта':'')));bottom.append(price);if(item.volume_liters != null)media.append(el('span','oil-card-volume',volumeLabel(item.volume_liters)));const specLabel=el('span','oil-card-category',item.category?.toUpperCase() || (item.catalog_group ? catalogGroup(item).toUpperCase() : 'МОТОРНОЕ МАСЛО'));body.prepend(specLabel);button.append(media,body);
   bottom.append(catalogueAction(item, productDisplayName(item), entries, question=>{
    openItem(item,button);
    const field=document.querySelector('#oil-question');
    field.value=question;
    field.focus();
   }));button.addEventListener('click',()=>openItem(item,button));article.append(button,bottom);grid.append(article);
  }
  if(enter&&found.length){
   grid.dataset.oilEntrance=entranceObserver?'pending':'playing';
   entranceObserver?.observe(grid);
  }
  const active=Object.values(filters()).some(Boolean);result.textContent='Найдено: '+found.length;reset.hidden=!active;empty.hidden=items.length>0;noResults.hidden=!items.length||found.length>0;more.hidden=shown>=found.length;more.textContent='Показать ещё ('+Math.min(12,Math.max(0,found.length-shown))+')';}
 function changed(){if(!items.length)return;shown=12;render();}
 query.addEventListener('input',changed);for(const control of [brand,volume,sae])control.addEventListener('change',changed);
 category.addEventListener('change',()=>{vehicleMake='';syncCategoryFilters();syncVehicleFilters();changed();});
 reset.addEventListener('click',()=>{query.value=category.value=vehicleMake='';syncCategoryMenu?.();syncCategoryFilters();syncVehicleFilters();changed();});more.addEventListener('click',()=>{shown+=12;render();});dialog.addEventListener('click',event=>{if(event.target===dialog){const box=dialog.getBoundingClientRect();if(event.clientX<box.left||event.clientX>box.right||event.clientY<box.top||event.clientY>box.bottom)dialog.close();}});dialog.addEventListener('close',()=>{if(!document.querySelector('dialog[open]'))opener?.focus({preventScroll:true});});
 const requestText=document.querySelector('#oil-request-text');
 const resetVkInquiry=bindVkInquiry({
  text:requestText,
  status:document.querySelector('#oil-request-status'),
  copy:document.querySelector('#oil-copy'),
  chat:document.querySelector('#oil-request-vk'),
 });
 document.querySelector('#oil-request').addEventListener('submit',event=>{event.preventDefault();requestText.value=oilRequest(selected,{car:document.querySelector('#oil-car').value,year:document.querySelector('#oil-year').value,engine:document.querySelector('#oil-engine').value,question:document.querySelector('#oil-question').value});document.querySelector('#oil-request-result').hidden=false;resetVkInquiry();});
 document.querySelector('#oil-request-shop').addEventListener('click',()=>{openShops();if(dialog.open)dialog.close();});
 const feeds=await Promise.all(['oils-catalogue','inventory-catalogue'].map(async name=>{
   const response=await fetch('./public/data/'+name+'.json');
   if(!response.ok)throw Error('catalogue');
   return response.json();
 }));
 entries=await deliveryStock;
 const [legacy, inventory]=feeds.map(feed=>feed.items||[]);
 const categoryOrder=new Map([['Моторные масла',0],['Трансмиссионные масла и жидкости',1]]);
 const deliveryPhotoRank=item=>Number(!deliveryAvailable(item,entries))*2+Number(!item.image?.path);
 const categoryRank=item=>categoryOrder.get(catalogGroup(item))??categoryOrder.size;
 items=[...legacy,...inventory]
   .sort((a,b)=>deliveryPhotoRank(a)-deliveryPhotoRank(b)||categoryRank(a)-categoryRank(b));
 for(const name of [...new Set(items.map(catalogGroup))].sort((a,b)=>a.localeCompare(b,'ru'))){
   const option=el('option','',name);option.value=name;category.append(option);
 }if(items.length){syncCategoryMenu=mountCategoryMenu(category,'product-category-label');syncCategoryFilters();syncVehicleFilters();render(true);}else{grid.replaceChildren();result.textContent='В каталоге пока нет товаров.';}
}
