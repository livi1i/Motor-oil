import { updateDirectionPhone } from './shop.js?v=report-catalogue-2';
import { locationPhone, phoneHref } from './location-phones.js';
import { mountWashCatalogue } from './wash-catalogue.js';
import { mountCategoryMenu } from './category-menu.js';
import { bindVkInquiry } from './vk-inquiry.js';
import { serviceWorkDetails } from './service-work-details.js?v=sto-price-20261214';
const mainBase = new URL('./', document.baseURI);
const base = document.querySelector('base') || document.createElement('base');
base.href = mainBase.href;
if (!base.isConnected) document.head.prepend(base);
const mainRoutes = {
  '': {direction:'oils', target:'directions'},
  'avtotovary/': {direction:'oils', target:'oil-catalogue'},
  'sto/': {direction:'sto', target:'services'},
  'avtomoyka/': {direction:'wash', target:'wash-prices'},
  'reviews/': {target:'reviews'},
  'otzyvy/': {target:'reviews'},
  'contacts/': {target:'locations'},
  'adresa/': {target:'locations'},
};
const directionPaths = {oils:'avtotovary/', sto:'sto/', wash:'avtomoyka/'};
const legacySections = {
  '#top':'directions', '#directions':'directions', '#oil-catalogue':'oil-catalogue',
  '#services':'services', '#wash-prices':'wash-prices', '#reviews':'reviews', '#locations':'locations',
};
function routeForUrl(url) {
  if (url.origin !== mainBase.origin || !url.pathname.startsWith(mainBase.pathname)) return null;
  const path=url.pathname.slice(mainBase.pathname.length).replace(/index\.html$/, '');
  if (!Object.hasOwn(mainRoutes,path)) return null;
  return {path,...mainRoutes[path]};
}
function showRoute(route,focus=false) {
  if (route.direction) chooseDirection(route.direction,focus);
  if (route.target==='oil-catalogue') loadOilCatalogue();
  requestAnimationFrame(()=>document.getElementById(route.target)?.scrollIntoView());
}
function openRoute(path,target,focus=false) {
  const route=mainRoutes[path];
  if (!route) return;
  const next={target:target||route.target,direction:route.direction||active};
  const url=new URL(path,mainBase);
  if (url.pathname !== location.pathname || location.hash) history.pushState(next,'',url);
  else history.replaceState(next,'',url);
  showRoute(next,focus);
}
const tabs=[...document.querySelectorAll('[data-direction]')],video=document.querySelector('#direction-video'),toggle=document.querySelector('#video-toggle');
const reduced=matchMedia('(prefers-reduced-motion: reduce)');
const panels={oils:{title:'Магазин автотоваров<br>в Пскове',description:'Масла, фильтры, автохимия и другие автотовары. Выберите нужное в каталоге и напишите нам,\nчтобы уточнить наличие.',action:'Найти магазин',file:'oils-nov09',alt:'Видео о моторном масле'},sto:{title:'СТО<br>в Пскове',description:'Ремонт автомобиля в «Моторе». Выберите удобный адрес СТО и уточните работы, которые нужны вашей машине.',action:'Найти СТО',file:'service-nov09',alt:'Видео об обслуживании автомобиля'},wash:{title:'Автомойка<br>в Пскове',description:'Мойка кузова, уборка салона и уход за автомобилем на Инженерной улице. Выберите класс авто, чтобы посмотреть услуги и цены.',action:'Найти автомойку',file:'wash-nov09',alt:'Автомобиль на автомойке'}};
let active='oils',locations=[],filter='all',map=null,markers=new Map(),group;
// Regular weekly hours from user confirmation and the verified Engineering Street service listing.
const dailyHours=Array(7).fill(['09:00','21:00']);
const shopHours=[...Array(5).fill(['09:00','20:00']),...Array(2).fill(['09:00','19:00'])];
const branchHours={
  '70000001043352451':dailyHours, // https://2gis.ru/pskov/firm/70000001043352451
  '12666903233200792':[...Array(6).fill(['09:00','19:00']),['09:00','16:00']],
  '12666903233200819':shopHours,
  '70000001053079552':shopHours,
  '70000001049590525':dailyHours,
};
const moscowClock=new Intl.DateTimeFormat('en-GB',{
  timeZone:'Europe/Moscow',weekday:'short',hour:'2-digit',minute:'2-digit',hourCycle:'h23',
});
const weekdays=['Mon','Tue','Wed','Thu','Fri','Sat','Sun'];
const hoursSummary=document.querySelector('#header-hours-summary');
const hoursAddresses=document.querySelector('#header-hours-addresses');
let renderedHours='';

function updateHeaderHours(){
  const now=Object.fromEntries(moscowClock.formatToParts().map(({type,value})=>[type,value]));
  const day=weekdays.indexOf(now.weekday);
  const time=now.hour+':'+now.minute;
  const branches=locations.filter(location=>location.type===active).map(location=>{
    const hours=branchHours[location.id]?.[day];
    const state=hours===undefined?'unknown':hours&&time>=hours[0]&&time<hours[1]?'open':'closed';
    return {address:location.address, hours:hours?.join('–')||'', state};
  });
  const open=branches.filter(branch=>branch.state==='open').length;
  const allKnown=branches.length>0&&branches.every(branch=>branch.state!=='unknown');
  const sharedHours=allKnown&&branches.every(branch=>branch.hours===branches[0].hours)?branches[0].hours:'';
  const state=open?'open':allKnown?'closed':'unknown';
  const partiallyOpen=allKnown&&open===1&&branches.length>1;
  const shownBranches=partiallyOpen?branches.filter(branch=>branch.state==='open'):branches;
  const schedules=[...new Set(shownBranches.map(branch=>branch.hours).filter(Boolean))];
  const label=state==='unknown'?'График уточняется':state==='open'?'Открыто':'Закрыто';
  const summary=[label,partiallyOpen?shownBranches[0].address:'',schedules.join(' / ')].filter(Boolean).join(' · ');
  const renderKey=JSON.stringify({summary,branches});
  if(renderKey===renderedHours)return;
  renderedHours=renderKey;
  hoursSummary.replaceChildren();
  const summaryText=document.createElement('span');summaryText.className='hours-summary-text';summaryText.textContent=summary;
  const chevron=document.createElement('span');chevron.className='hours-chevron';chevron.setAttribute('aria-hidden','true');chevron.innerHTML='<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round"><path d="m6 9 6 6 6-6"/></svg>';
  hoursSummary.append(summaryText,chevron);
  hoursSummary.setAttribute('aria-label',summary+'. Посмотреть график всех адресов');
  hoursSummary.dataset.state=state;
  const states={open:'Открыто',closed:'Закрыто',unknown:'График уточняется'};
  hoursAddresses.replaceChildren(...branches.map(branch=>{
    const item=document.createElement('li');
    const address=document.createElement('strong');
    address.textContent=branch.address;
    const status=document.createElement('span');
    status.dataset.state=branch.state;
    status.textContent=branch.hours?states[branch.state]+' · '+branch.hours:states[branch.state];
    item.append(address,status);
    return item;
  }));
}
setInterval(updateHeaderHours,30_000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden)updateHeaderHours();});
const videoFallback=document.querySelector('.video-fallback');
const videoSymbol=document.querySelector('#video-toggle-symbol');

let videoInView=false;
let playbackIntent=null;

function forceMute(){
  video.muted=true;
  video.defaultMuted=true;
  video.volume=0;
}

function updatePlayback(){
  const paused=video.paused;
  toggle.setAttribute('aria-label',paused?'Смотреть видео без звука':'Пауза видео');
  videoSymbol.dataset.icon=paused?'play':'pause';

}

function syncVideo(){
  const visible=videoInView&&!document.hidden;
  const shouldPlay=visible&&(playbackIntent??!reduced.matches);
  video.autoplay=shouldPlay;
  if(visible&&!video.hasAttribute('src')){
    video.preload='metadata';
    video.src='./assets/videos/'+panels[active].file+'.mp4';
  }
  if(shouldPlay&&video.paused){
    forceMute();
    video.play().catch(updatePlayback);
  }else if(!shouldPlay&&!video.paused){
    video.pause();
  }
}

function changeVideo(data){
  playbackIntent=null;
  video.pause();
  video.autoplay=false;
  if(video.hasAttribute('src')){
    video.removeAttribute('src');
    video.load();
  }
  video.setAttribute('aria-label',data.alt);
  video.hidden=false;
  videoFallback.hidden=true;
  toggle.hidden=false;
  updatePlayback();
  syncVideo();
}

toggle.addEventListener('click',()=>{
  playbackIntent=video.paused;
  syncVideo();
});
video.addEventListener('play',updatePlayback);
video.addEventListener('pause',updatePlayback);
video.addEventListener('volumechange',()=>{if(!video.muted||video.volume!==0)forceMute();});
video.addEventListener('error',()=>{
  if(!video.hasAttribute('src'))return;
  video.hidden=true;
  videoFallback.hidden=false;
  toggle.hidden=true;
});
video.addEventListener('loadedmetadata',()=>{if(reduced.matches&&video.currentTime===0)video.currentTime=.01;});
document.addEventListener('visibilitychange',syncVideo);
reduced.addEventListener('change',syncVideo);
forceMute();
updatePlayback();

const heroWrap=document.querySelector('.hero-wrap');
function replayStageIntro(){
  if(reduced.matches)return;
  heroWrap.classList.remove('entering');
  // Commit removal before restarting the copy and video together, even within one frame.
  void heroWrap.offsetWidth;
  heroWrap.classList.add('entering');
}
function chooseDirection(key,focus=false){if(!panels[key])return;const directionChanged=key!==active;active=key;updateDirectionPhone(key);syncServicesVisibility();updateHeaderHours();const data=panels[key];tabs.forEach(tab=>{const chosen=tab.dataset.direction===key;tab.classList.toggle('active',chosen);tab.setAttribute('aria-selected',chosen);if(chosen)tab.setAttribute('aria-current','true');else tab.removeAttribute('aria-current');tab.tabIndex=chosen?0:-1;if(chosen&&focus)tab.focus();});document.querySelector('#direction-panel').setAttribute('aria-labelledby','tab-'+key);document.querySelector('#hero-title').innerHTML=data.title;document.querySelector('#description').textContent=data.description;document.querySelector('#direction-action').textContent=key==='sto'?'Услуги и цены':key==='oils'?'Каталог автотоваров':'Услуги и цены';document.querySelector('#direction-action').href=new URL(directionPaths[key],mainBase);if(directionChanged){changeVideo(data);replayStageIntro();}}
tabs.forEach((tab,index)=>{tab.addEventListener('click',()=>{openRoute(directionPaths[tab.dataset.direction],'directions');});tab.addEventListener('keydown',event=>{let next;if(event.key==='ArrowRight')next=(index+1)%tabs.length;if(event.key==='ArrowLeft')next=(index-1+tabs.length)%tabs.length;if(event.key==='Home')next=0;if(event.key==='End')next=tabs.length-1;if(next!==undefined){event.preventDefault();openRoute(directionPaths[tabs[next].dataset.direction],'directions',true);}});});
const htmlEscape=value=>String(value).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
function renderList() {
 const target = document.querySelector('#location-list');
 target.replaceChildren();
 for (const loc of locations.filter(loc => filter === 'all' || loc.type === filter)) {
  const entry = document.createElement('article');
  entry.className = 'location-entry';
  entry.dataset.id = loc.id;
  const details = document.createElement('div');
  details.className = 'location-details';
  const button = document.createElement('button');
  button.type = 'button';
  button.className = 'location-focus';
  button.innerHTML = '<span class="location-type">' + htmlEscape(loc.type_label) +
    '</span><span class="location-address">' + htmlEscape(loc.address) + '</span>';
  button.setAttribute('aria-label', 'Показать на карте: ' + loc.type_label + ', ' + loc.address);
  button.addEventListener('click', () => focusLocation(loc));
  details.append(button);
  const number = locationPhone(loc);
  if (number) {
   const call = document.createElement('a');
   call.className = 'location-phone';
   call.href = phoneHref(number);
   call.textContent = number;
   call.setAttribute('aria-label', 'Позвонить: ' + loc.type_label + ', ' + loc.address + ', ' + number);
   details.append(call);
  }
  const link = document.createElement('a');
  link.className = 'location-link';
  link.href = loc.cardURL;
  link.target = '_blank';
  link.rel = 'noopener noreferrer';
  link.setAttribute('aria-label', 'Открыть в 2ГИС: ' + loc.type_label + ', ' + loc.address);
  link.textContent = '↗';
  entry.append(details, link);
  target.append(entry);
 }
}
let selectedLocation=null;
async function focusLocation(loc){
 selectedLocation=loc;
 document.querySelectorAll('.location-entry').forEach(entry=>{entry.classList.toggle('selected',entry.dataset.id===loc.id);});
 const selectedEntry=document.querySelector('.location-entry.selected');
 if(selectedEntry&&!reduced.matches){selectedEntry.getAnimations().forEach(animation=>animation.cancel());selectedEntry.animate([{transform:'translateY(0)'},{transform:'translateY(-7px)',offset:.45},{transform:'translateY(0)'}],{duration:450,easing:'cubic-bezier(.2,.7,.3,1)'});}
 const mapShell=document.querySelector('.map-shell');mapShell.classList.remove('map-changing');void mapShell.offsetWidth;mapShell.classList.add('map-changing');
 await loadMap();
 updateMarkers();
}
function setFilter(key){
 filter=key;selectedLocation=null;
 document.querySelectorAll('[data-filter]').forEach(button=>{button.classList.toggle('selected',button.dataset.filter===filter);button.setAttribute('aria-pressed',button.dataset.filter===filter);});
 renderList();updateMarkers();
}
document.querySelectorAll('[data-filter]').forEach(button=>button.addEventListener('click',()=>setFilter(button.dataset.filter)));
document.querySelector('#direction-action').addEventListener('click',()=>setFilter(active));
function updateMarkers(){
 if(!map)return;
 const shown=locations.filter(loc=>filter==='all'||loc.type===filter);
 if(!shown.length)return;
 const center=selectedLocation||{lng:shown.reduce((sum,loc)=>sum+loc.lng,0)/shown.length,lat:shown.reduce((sum,loc)=>sum+loc.lat,0)/shown.length};
 const params=new URLSearchParams({ll:center.lng+','+center.lat,z:selectedLocation?'17':shown.length===1?'16':'12',l:'map',pt:shown.map(loc=>loc.lng+','+loc.lat+',pm2'+({oils:'rd',sto:'gr',wash:'bl'}[loc.type])+'m').join('~')});
 const next='https://yandex.ru/map-widget/v1/?'+params;
 if(map.src!==next)map.src=next;
 map.title=selectedLocation?selectedLocation.type_label+' — '+selectedLocation.address:'Адреса Мотор на Яндекс Картах';
 const mapLink=document.querySelector('#map-open-yandex');
 if(mapLink){mapLink.href='https://yandex.ru/maps/?'+params;mapLink.textContent=(selectedLocation?selectedLocation.address+' · ':'')+'Открыть Яндекс Карты ↗';}
}
function loadMap(){
 if(!map){
  map=document.createElement('iframe');map.className='yandex-map';map.loading='lazy';map.referrerPolicy='strict-origin-when-cross-origin';map.allowFullscreen=true;
  map.addEventListener('error',()=>{document.querySelector('.map-error').hidden=false;});
  document.querySelector('#map').replaceChildren(map);
  const mapLink=document.createElement('a');mapLink.id='map-open-yandex';mapLink.className='map-open-yandex';mapLink.target='_blank';mapLink.rel='noopener noreferrer';document.querySelector('.map-shell').append(mapLink);updateMarkers();
 }
 return Promise.resolve();
}

async function loadLocations(){
  try{
    const response=await fetch('./data/research/locations.json?v=engineering-sto-1');
    if(!response.ok)throw Error('locations');
    const data=await response.json();
    locations=data.locations.map(location=>location.type==='wash'?{...location,type_label:'Автомойка'}:location);
    updateHeaderHours();
    renderList();
    if(typeof IntersectionObserver!=='function'){
      loadMap();
      return;
    }
    const observer=new IntersectionObserver(entries=>{
      if(!entries.some(entry=>entry.isIntersecting))return;
      observer.disconnect();
      loadMap();
    },{rootMargin:'250px'});
    observer.observe(document.querySelector('#map'));
  }catch{
    document.querySelector('#location-list').textContent='Адреса временно недоступны.';
    document.querySelector('.map-error').hidden=false;
  }
}
loadLocations();

// STO-only catalogue. All names and prices are generated directly from the accepted services.json.
const directionNav = {
 oils:['Каталог автотоваров','avtotovary/'],
 sto:['Услуги и цены','sto/'],
 wash:['Услуги и цены автомойки','avtomoyka/'],
};
const directionNavLink=document.querySelector('.header .oils-nav');
const faqPanels=document.querySelectorAll('[data-faq-direction]');
function syncServicesVisibility(){
 const [label, href]=directionNav[active];
 directionNavLink.textContent=label;
 directionNavLink.href=new URL(href,mainBase);
 for(const panel of faqPanels)panel.hidden=panel.dataset.faqDirection!==active;
document.querySelector('#oil-catalogue').hidden=active!=='oils';const selected=active==='sto';document.querySelector('#services').hidden=!selected;document.querySelector('#wash-prices').hidden=active!=='wash';if(active==='wash')mountWashCatalogue();}
const serviceImagePaths={"sto-fuel-01":"./assets/images/services-unique/sto-fuel-01.jpg","sto-fuel-02":"./assets/images/services-unique/sto-fuel-02.jpg","sto-fuel-03":"./assets/images/services-unique/sto-fuel-03.jpg","sto-fuel-04":"./assets/images/services-unique/sto-fuel-04.jpg","sto-fuel-05":"./assets/images/services-unique/sto-fuel-05.jpg","sto-fuel-06":"./assets/images/services-unique/sto-fuel-06.jpg","sto-engine-01":"./assets/images/services-unique/sto-engine-01.jpg","sto-engine-02":"./assets/images/services-unique/sto-engine-02.jpg","sto-engine-03":"./assets/images/services-unique/sto-engine-03.jpg","sto-engine-04":"./assets/images/services-unique/sto-engine-04.jpg","sto-engine-05":"./assets/images/services-unique/sto-engine-05.jpg","sto-engine-06":"./assets/images/services-unique/sto-engine-06.jpg","sto-engine-07":"./assets/images/services-unique/sto-engine-07.jpg","sto-engine-08":"./assets/images/services-unique/sto-engine-08.jpg","sto-engine-09":"./assets/images/services-unique/sto-engine-09.jpg","sto-engine-10":"./assets/images/services-unique/sto-engine-10.jpg","sto-engine-11":"./assets/images/services-unique/sto-engine-11.jpg","sto-engine-12":"./assets/images/services-unique/sto-engine-12.jpg","sto-engine-13":"./assets/images/services-unique/sto-engine-13.jpg","sto-engine-14":"./assets/images/services-unique/sto-engine-14.jpg","sto-engine-15":"./assets/images/services-unique/sto-engine-15.jpg","sto-engine-16":"./assets/images/services-unique/sto-engine-16.jpg","sto-steering-01":"./assets/images/services-unique/sto-steering-01.jpg","sto-steering-02":"./assets/images/services-unique/sto-steering-02.jpg","sto-steering-03":"./assets/images/services-unique/sto-steering-03.jpg","sto-steering-04":"./assets/images/services-realism/sto-steering-04.jpg","sto-steering-05":"./assets/images/services-unique/sto-steering-05.jpg","sto-cooling-01":"./assets/images/services-unique/sto-cooling-01.jpg","sto-cooling-02":"./assets/images/services-unique/sto-cooling-02-gloves-v2.jpg","sto-cooling-03":"./assets/images/services-unique/sto-cooling-03.jpg","sto-cooling-04":"./assets/images/services-unique/sto-cooling-04.jpg","sto-cooling-05":"./assets/images/services-unique/sto-cooling-05.jpg","sto-cooling-06":"./assets/images/services-realism/sto-cooling-06-no-faces.jpg","sto-suspension-01":"./assets/images/services-realism/sto-suspension-01-no-faces.jpg","sto-suspension-02":"./assets/images/services-realism/sto-suspension-02.jpg","sto-suspension-03":"./assets/images/services-unique/sto-suspension-03.jpg","sto-suspension-04":"./assets/images/services-unique/sto-suspension-04.jpg","sto-suspension-05":"./assets/images/services-unique/sto-suspension-05.jpg","sto-suspension-06":"./assets/images/services-unique/sto-suspension-06.jpg","sto-suspension-07":"./assets/images/services-unique/sto-suspension-07.jpg","sto-suspension-08":"./assets/images/services-realism/sto-suspension-08.jpg","sto-suspension-09":"./assets/images/services-unique/sto-suspension-09.jpg","sto-suspension-10":"./assets/images/services-unique/sto-suspension-10.jpg","sto-suspension-11":"./assets/images/services-unique/sto-suspension-11.jpg","sto-suspension-12":"./assets/images/services-unique/sto-suspension-12.jpg","sto-suspension-13":"./assets/images/services-unique/sto-suspension-13-gloves-v2.jpg","sto-suspension-14":"./assets/images/services-unique/sto-suspension-14.jpg","sto-suspension-15":"./assets/images/services-unique/sto-suspension-15.jpg","sto-suspension-16":"./assets/images/services-unique/sto-suspension-16.jpg","sto-suspension-17":"./assets/images/services-unique/sto-suspension-17.jpg","sto-suspension-18":"./assets/images/services-unique/sto-suspension-18.jpg","sto-suspension-19":"./assets/images/services-unique/sto-suspension-19.jpg","sto-suspension-20":"./assets/images/services-unique/sto-suspension-20.jpg","sto-suspension-21":"./assets/images/services-unique/sto-suspension-21.jpg","sto-suspension-22":"./assets/images/services-unique/sto-suspension-22.jpg","sto-suspension-23":"./assets/images/services-unique/sto-suspension-23.jpg","sto-suspension-24":"./assets/images/services-unique/sto-suspension-24.jpg","sto-diagnostics-01":"./assets/images/services-realism/sto-diagnostics-01.jpg","sto-diagnostics-02":"./assets/images/services-realism/sto-diagnostics-02-no-faces.jpg","sto-diagnostics-03":"./assets/images/services-unique/sto-diagnostics-03.jpg","sto-maintenance-01":"./assets/images/services-realism/sto-maintenance-01.jpg","sto-maintenance-02":"./assets/images/services-unique/sto-maintenance-02.jpg","sto-maintenance-03":"./assets/images/services-unique/sto-maintenance-03.jpg","sto-maintenance-04":"./assets/images/services-realism/sto-maintenance-04.jpg","sto-maintenance-05":"./assets/images/services-realism/sto-maintenance-05-no-faces.jpg","sto-maintenance-06":"./assets/images/services-unique/sto-maintenance-06.jpg","sto-maintenance-07":"./assets/images/services-unique/sto-maintenance-07.jpg","sto-maintenance-08":"./assets/images/services-unique/sto-maintenance-08.jpg","sto-maintenance-09":"./assets/images/services-realism/sto-maintenance-09.jpg","sto-maintenance-10":"./assets/images/services-unique/sto-maintenance-10.jpg","sto-maintenance-11":"./assets/images/services-realism/sto-maintenance-11-branded-hands-v2.jpg","sto-maintenance-12":"./assets/images/services-unique/sto-maintenance-12.jpg","sto-maintenance-13":"./assets/images/services-unique/sto-maintenance-13.jpg","sto-fluids-01":"./assets/images/services-realism/sto-fluids-01.jpg","sto-fluids-02":"./assets/images/services-realism/sto-fluids-02.jpg","sto-fluids-03":"./assets/images/services-realism/sto-fluids-03.jpg","sto-fluids-04":"./assets/images/services-realism/sto-fluids-04.jpg","group-tyres":"./assets/images/services-realism/group-tyres.jpg","group-lights":"./assets/images/services-unique/group-lights.jpg","group-heater":"./assets/images/services-realism/group-heater.jpg","group-fuel":"./assets/images/services-unique/group-fuel.jpg","group-engine":"./assets/images/services-unique/group-engine.jpg","group-ac":"./assets/images/services-realism/group-ac.jpg","group-transmission":"./assets/images/services-realism/group-transmission.jpg","group-steering":"./assets/images/services-unique/group-steering.jpg","group-cooling":"./assets/images/services-unique/group-cooling.jpg","group-alignment":"./assets/images/services-unique/group-alignment.jpg","group-suspension":"./assets/images/services-realism/group-suspension.jpg","group-diagnostics":"./assets/images/services-realism/group-diagnostics.jpg","group-maintenance":"./assets/images/services-unique/group-maintenance.jpg","group-fluids":"./assets/images/services-realism/group-fluids.jpg"};
function serviceIllustration(group,name,jobId=null){
 const figure=document.createElement('figure');figure.className='service-photo';
 const image=document.createElement('img');image.src=jobId&&group.startsWith('engineering-')
  ? './assets/images/services-branches/engineering-'+jobId+'.webp'
  : jobId?.startsWith('eng-')||jobId?.startsWith('sov-')
  ? './assets/images/services-branches/'+jobId+'.webp'
  : serviceImagePaths[jobId||'group-'+group];image.alt='Иллюстрация — '+name;image.width=900;image.height=600;image.loading='lazy';image.decoding='async';
 figure.append(image);return figure;
}
const serviceAddresses=[...document.querySelectorAll('[data-service-address]')];
let serviceAddress=serviceAddresses[0];
const serviceAddressText=()=>serviceAddress.querySelector('.service-address-name').textContent.trim();
const servicePhones={
 engineering:['+7 953 243-74-74'],
 sovetskaya:['+7 953 243-38-38'],
};
const wheelSize=document.querySelector('#service-wheel-size');
const wheelControl=wheelSize.closest('.service-wheel-control');
const servicePriceFormat=new Intl.NumberFormat('ru-RU',{style:'currency',currency:'RUB',maximumFractionDigits:0});
mountCategoryMenu(wheelSize,'service-wheel-size-label');

function availableAtServiceAddress(element){
 const addresses=element.dataset.serviceAddresses;
 return !addresses||addresses.split(/\s+/).includes(serviceAddress.dataset.serviceAddress);
}
const engineeringSections = [
 {key:'suspension', name:'Ремонт подвески', include:id=>/^sto-suspension-(?:0[1-9]|1[0-3])$/.test(id)},
 {key:'brakes', name:'Ремонт тормозной системы', include:id=>/^sto-suspension-(?:1[4-9]|2[0-4])$/.test(id)},
 {key:'fluids', name:'Замена технических жидкостей', include:id=>/^sto-fluids-|^sto-maintenance-(?:01|09|11)$/.test(id)},
 {key:'ac', name:'Диагностика и заправка кондиционеров', include:id=>/^eng-10[1-57]$/.test(id)},
 {key:'alignment', name:'Сход - развал', search:'развал схождение', include:id=>id==='eng-56'},
];
const serviceGroups=document.querySelector('.service-groups');
const publishedPriceRows=[...serviceGroups.querySelectorAll('[data-price-row]')];
const tyresGroup=serviceGroups.querySelector('[data-service-group="tyres"]');
for(const {key,name,search,include} of engineeringSections){
 const group=document.createElement('article');
 group.className='service-group service-card';
 group.dataset.serviceGroup='engineering-'+key;
 group.dataset.serviceName=name;
 group.dataset.serviceAddresses='engineering';
 if(search)group.dataset.serviceSearch=search;
 const table=document.createElement('table');
 const prices=document.createElement('tbody');
 prices.append(...publishedPriceRows.filter(row=>include(row.dataset.priceRow)).map(row=>row.cloneNode(true)));
 table.append(prices);
 const detail=document.createElement('div');
 detail.className='service-detail';
 detail.append(table);
 const list=document.createElement('details');
 list.className='service-price-list';
 list.append(detail);
 const heading=tyresGroup.querySelector('.service-card-heading').cloneNode(true);
 heading.querySelector('.service-name').textContent=name;
 const description=document.createElement('p');
 description.className='service-description';
 group.append(heading,description,list);
 tyresGroup.before(group);
}

for(const group of document.querySelectorAll('[data-service-group]')){
 if(serviceImagePaths['group-'+group.dataset.serviceGroup]) group.prepend(serviceIllustration(group.dataset.serviceGroup,group.dataset.serviceName));
 const details=group.querySelector('.service-price-list');
 if(!details)continue;
 const jobs=document.createElement('div');jobs.className='service-jobs';
 for(const row of details.querySelectorAll('[data-price-row]')){
  const byDiameter=Boolean(row.dataset.wheelPrices);
  const tile=document.createElement('article');tile.className='service-card service-work-card';tile.dataset.priceRow=row.dataset.priceRow;
  if(row.dataset.serviceAddresses)tile.dataset.serviceAddresses=row.dataset.serviceAddresses;
  const heading=document.createElement('h4');heading.textContent=row.querySelector('th').childNodes[0].textContent.trim();
  const price=document.createElement('span');price.textContent=row.querySelector('td').textContent;
  if(row.dataset.wheelPrices)price.dataset.wheelPrices=row.dataset.wheelPrices;
  const call=document.createElement('button');
  call.type='button';
  call.className='filter service-inquiry';
  call.textContent='Позвонить или уточнить';
  call.setAttribute('aria-haspopup','dialog');
  call.addEventListener('click',()=>openServiceInquiry(heading.textContent,byDiameter?wheelSize.selectedOptions[0].text:''));
  const cardHeading=group.querySelector('.service-card-heading').cloneNode(true);
  heading.className='service-name';
  cardHeading.querySelector('.service-name').replaceWith(heading);
  const description=serviceWorkDetails[row.dataset.priceRow];
  const actions=document.createElement('div');actions.className='service-card-actions';
  price.className='service-cover-price';
  actions.append(call,price);
  tile.append(serviceIllustration(group.dataset.serviceGroup,heading.textContent,row.dataset.priceRow),cardHeading);
  const note=document.createElement('p');
  note.className='service-description';
  note.textContent=description;
  const condition=row.querySelector('.service-condition');
  if(condition)note.append(condition.cloneNode(true));
  tile.append(note);
  tile.append(actions);
  jobs.append(tile);
 }
 details.querySelector('.service-detail').replaceChildren(jobs);
}
const serviceSearch=document.querySelector('#service-search');
const serviceTools=serviceSearch.closest('.service-tools');
const serviceReset=document.querySelector('#service-reset');
const serviceEmpty = document.querySelector('.service-empty');
const serviceExpand=document.querySelector('#service-expand');
serviceExpand.remove();
const serviceCards=[...document.querySelectorAll('[data-service-group]')].map(card=>({card,name:card.dataset.serviceName,description:card.querySelector('.service-description').textContent,rows:[...card.querySelectorAll('[data-price-row]')]}));
const categoryNav=document.createElement('div');categoryNav.className='service-categories';categoryNav.setAttribute('role','group');categoryNav.setAttribute('aria-label','Разделы услуг СТО');
const workSections=document.createElement('div');workSections.className='wash-sections service-work-sections';
serviceTools.after(categoryNav);
document.querySelector('.service-groups').replaceWith(workSections);
let serviceCategory='all';
const categoryLabel=document.createElement('label');categoryLabel.className='service-category-label';categoryLabel.htmlFor='service-category';categoryLabel.id='service-category-label';categoryLabel.textContent='Раздел услуг';
const categorySelect=document.createElement('select');categorySelect.id='service-category';categorySelect.className='service-category-select';categoryNav.append(categoryLabel,categorySelect);
categorySelect.addEventListener('change',()=>{serviceCategory=categorySelect.value;searchServices();});
for(const item of [{name:'Все услуги',key:'all'},...serviceCards.map(item=>({name:item.name,key:item.card.dataset.serviceGroup}))]){
 const option=document.createElement('option');option.value=item.key;option.textContent=item.name;categorySelect.append(option);
}
const syncServiceCategoryMenu=mountCategoryMenu(categorySelect,'service-category-label');
for(const item of serviceCards){
 const section=document.createElement('section');
 const title=document.createElement('h3');
 title.className='wash-section-title';
 title.textContent=item.name;
 const isTyres=item.card.dataset.serviceGroup==='tyres';
 const grid=document.createElement('div');grid.className='service-work-grid';
 if(item.rows.length){
  grid.append(...item.rows);
 }else{
  const button=item.card.querySelector('[data-service-inquiry]');
  button.addEventListener('click',()=>openServiceInquiry(item.name));
  button.parentElement.prepend(button);
  grid.append(item.card);
 }
 section.append(title);
 if(isTyres)section.append(wheelControl);
 section.append(grid);
 workSections.append(section);
 item.section=section;
}
const serviceNormalize=text=>text.toLocaleLowerCase('ru').replace(/ё/g,'е').replace(/[^\p{L}\p{N}]+/gu,' ').trim();
function searchServices(){
 const tyres=serviceAddress.dataset.serviceAddress==='engineering';
 wheelControl.hidden=!(tyres&&(serviceCategory==='all'||serviceCategory==='tyres'));
 for(const option of categorySelect.options){
  option.hidden=option.value!=='all'&&!serviceCards.some(({card})=>card.dataset.serviceGroup===option.value&&availableAtServiceAddress(card));
 }
 const query=serviceNormalize(serviceSearch.value);
 const words=query.split(' ').filter(Boolean);
 const matches=(...parts)=>{
  const tokens=serviceNormalize(parts.join(' ')).split(' ');
  return words.every(word=>tokens.some(token=>token.startsWith(word)));
 };
 let works=0;
 for(const item of serviceCards){
  const available=availableAtServiceAddress(item.card);
  const chosen=available&&(serviceCategory==='all'||serviceCategory===item.card.dataset.serviceGroup);
  const groupSearch=[item.name,item.card.dataset.serviceSearch];
  const showStandalone=chosen&&!item.rows.length&&matches(...groupSearch,item.description);
  item.section.hidden=!showStandalone;
  if(showStandalone)works++;
  for(const row of item.rows){
   const price=row.querySelector('[data-wheel-prices]');
   if(tyres&&price){
    const amount=Number(price.dataset.wheelPrices.split(',')[Number(wheelSize.value)]);
    price.textContent='от '+servicePriceFormat.format(amount);
   }
   row.hidden=!(chosen&&availableAtServiceAddress(row)&&matches(...groupSearch,row.textContent));
   if(!row.hidden){item.section.hidden=false;works++;}
  }
 }
 categorySelect.value=serviceCategory;
 syncServiceCategoryMenu();
 workSections.hidden=works===0;
 serviceEmpty.hidden=works>0;
 serviceEmpty.querySelector('a').href=phoneHref(servicePhones[serviceAddress.dataset.serviceAddress][0]);
 document.querySelector('#service-results').textContent=works?'Услуг в разделе: '+works:'Ничего не найдено';
 serviceReset.hidden=!query;
}
for(const button of serviceAddresses){
 button.addEventListener('click',()=>{
  if(button===serviceAddress)return;
  serviceAddress.setAttribute('aria-pressed','false');
  serviceAddress=button;
  button.setAttribute('aria-pressed','true');
  serviceCategory='all';
  serviceSearch.value='';
  searchServices();
 });
}
wheelSize.addEventListener('change',searchServices);
serviceSearch.addEventListener('input',searchServices);
serviceReset.addEventListener('click',()=>{serviceSearch.value='';searchServices();serviceSearch.focus();});
searchServices();

const serviceDialog=document.querySelector('#service-dialog');
const serviceRequestText=document.querySelector('#service-request-text');
const serviceRequestName=document.querySelector('#service-inquiry-name');
const serviceDialogCall=document.querySelector('#service-dialog-call');
const serviceDialogPhone=document.querySelector('#service-dialog-phone');
const resetServiceInquiry=bindVkInquiry({
  text:serviceRequestText,
  status:document.querySelector('#service-request-status'),
  copy:document.querySelector('#service-copy'),
  chat:document.querySelector('#service-request-vk'),
});

function openServiceInquiry(name,wheel=''){
  const address=serviceAddressText();
  const work=wheel ? name+' · '+wheel : name;
  serviceRequestName.textContent=work;
  serviceRequestText.value='Здравствуйте! Интересует работа «'+work+'» в СТО по адресу '+address+'. Подскажите стоимость и условия записи.';
  document.querySelector('#service-dialog-branch').textContent=serviceAddress.querySelector('.service-address-kind').textContent+' · '+address;
  const phone=servicePhones[serviceAddress.dataset.serviceAddress][0];
  serviceDialogCall.href=phoneHref(phone);
  serviceDialogPhone.textContent=phone;
  resetServiceInquiry();
  serviceDialog.showModal();
}

for(const link of document.querySelectorAll('[data-location-direction]')){
 link.addEventListener('click',()=>setFilter(link.dataset.locationDirection));
}


if(!reduced.matches&&typeof IntersectionObserver==='function'){
  const introObserver=new IntersectionObserver((entries,observer)=>{
    for(const entry of entries){
      if(!entry.isIntersecting)continue;
      entry.target.classList.replace('intro-pending','intro-playing');
      observer.unobserve(entry.target);
    }
  });
  for(const heading of document.querySelectorAll('#oil-catalogue .section-head,#services .section-head,#locations .section-head')){
    heading.classList.add('intro-pending');
    introObserver.observe(heading);
  }
}

const oilCatalogue=document.querySelector('#oil-catalogue');
let catalogueObserver;
let catalogueReady;
function loadOilCatalogue(){
  catalogueObserver?.disconnect();
  catalogueReady??=import('./catalogue.js?v=product-title-case-1')
    .then(({mountOilCatalogue})=>mountOilCatalogue({openShops:()=>setFilter('oils')}))
    .catch(()=>{
      document.querySelector('#oil-grid').replaceChildren();
      document.querySelector('#oil-results').textContent='Каталог временно недоступен. Обновите страницу, чтобы повторить загрузку.';
    })
    .finally(()=>document.querySelector('#oil-grid').setAttribute('aria-busy','false'));
}
directionNavLink.addEventListener('click',()=>{
  if(active==='oils')loadOilCatalogue();
});
oilCatalogue.addEventListener('focusin',loadOilCatalogue,{once:true});
oilCatalogue.addEventListener('pointerdown',loadOilCatalogue,{once:true});
if(typeof IntersectionObserver==='function'){
  catalogueObserver=new IntersectionObserver(entries=>{
    if(entries.some(entry=>entry.isIntersecting))loadOilCatalogue();
  },{rootMargin:'0px 0px -96px 0px'});
  catalogueObserver.observe(oilCatalogue);
}else{
  loadOilCatalogue();
}

if(typeof IntersectionObserver==='function'){
  const videoObserver=new IntersectionObserver(([entry])=>{
    videoInView=entry.isIntersecting;
    syncVideo();
  },{threshold:.01});
  videoObserver.observe(video.parentElement);
}else{
  videoInView=true;
  syncVideo();
}

const scrollProgress = document.querySelector('.scroll-progress');
let scrollProgressFrame = 0;

function updateScrollProgress() {
  if (scrollProgressFrame) return;
  scrollProgressFrame = requestAnimationFrame(() => {
    scrollProgressFrame = 0;
    const page = document.documentElement;
    const scrollableHeight = page.scrollHeight - page.clientHeight;
    const progress = scrollableHeight > 0 ? window.scrollY / scrollableHeight : 0;
    scrollProgress.style.setProperty('--scroll-progress', Math.min(1, Math.max(0, progress)));
  });
}

window.addEventListener('scroll', updateScrollProgress, { passive: true });
window.addEventListener('resize', updateScrollProgress);
if (typeof ResizeObserver === 'function') {
  new ResizeObserver(updateScrollProgress).observe(document.body);
}
updateScrollProgress();

// BlurFade-inspired, once-only reveals. Content remains visible without JavaScript.
if(!reduced.matches&&'IntersectionObserver' in window){
 const revealObserver=new IntersectionObserver(entries=>{for(const entry of entries){if(!entry.isIntersecting)continue;entry.target.classList.add('revealed');revealObserver.unobserve(entry.target);}},{threshold:.08});
 const watchReveal=node=>{if(node.matches?.('.service-card,.location-entry,.hero-foot,.oil-filters,.service-controls,.footer-main')){node.classList.add('reveal-ready');revealObserver.observe(node);}};
 document.querySelectorAll('.service-card,.location-entry,.hero-foot,.oil-filters,.service-controls,.footer-main').forEach(watchReveal);
 new MutationObserver(records=>{for(const record of records)for(const node of record.addedNodes)if(node.nodeType===1)watchReveal(node);}).observe(document.querySelector('#location-list'),{childList:true});
 reduced.addEventListener('change',()=>{if(reduced.matches){document.querySelectorAll('.reveal-ready').forEach(node=>node.classList.add('revealed'));revealObserver.disconnect();}});
}




// Run decorative section lighting only while the section is visible.
const backdropObserver=new IntersectionObserver(entries=>{for(const entry of entries)entry.target.classList.toggle('backdrop-visible',entry.isIntersecting);},{rootMargin:'80px'});
document.querySelectorAll('.services,.oil-catalogue').forEach(section=>backdropObserver.observe(section));

function restoreRoute(state) {
  const route=routeForUrl(new URL(location.href));
  if(!route)return;
  const legacyTarget=legacySections[location.hash];
  const legacyRoute=legacyTarget&&Object.values(mainRoutes).find(item=>item.target===legacyTarget);
  showRoute(state?.target?state:legacyRoute||route);
}
document.addEventListener('click',event=>{
  const link=event.target.closest('a[href]');
  if(!link||link.target||event.defaultPrevented||event.button!==0||event.ctrlKey||event.metaKey||event.altKey||event.shiftKey)return;
  const url=new URL(link.href);
  const route=routeForUrl(url);
  if(!route||url.hash)return;
  event.preventDefault();
  link.closest('dialog[open]')?.close();
  openRoute(route.path);
});
window.addEventListener('popstate',event=>restoreRoute(event.state));
if(location.hash||routeForUrl(new URL(location.href))?.path)restoreRoute(history.state);
