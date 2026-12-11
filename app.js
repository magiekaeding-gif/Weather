/**
 * app.js: the whole user interface (no framework, plain JavaScript modules).
 *
 * Flow in short:
 *   1. Saved places and settings live in localStorage (keys "wx-places", "wx-settings").
 *   2. setPlace() shows the cached forecast of a place immediately, then refresh() loads a new one
 *      (api.js averages several weather models) and renders it again.
 *   3. render*() functions rebuild one part of the screen from the data: hero card, info tiles, 7-day list, place chips.
 *   4. Search, places editor and settings are full-screen "pages" that open over the main screen.
 *
 * Files: api.js (data), chart.js (dotted chart), icons.js (icon set), sw.js (offline support).
 */
import {geocode,fetchForecast,reverseName} from './api.js';
import {ic,wxIcon} from './icons.js';
import {chartHtml,wireCue} from './chart.js';

const $=(s,r=document)=>r.querySelector(s), $$=(s,r=document)=>[...r.querySelectorAll(s)];
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const range=n=>Array.from({length:n},(_,i)=>i);
const store={
  get(k,d){try{const v=JSON.parse(localStorage.getItem(k));return v??d}catch{return d}},
  set(k,v){try{localStorage.setItem(k,JSON.stringify(v))}catch{}}
};

// Everything the screen is built from. `data` is the forecast of the active place `cur`.
/* ---------- state ---------- */
// Default settings. The info-tile thresholds decide when UV, wind, visibility and air quality tiles appear.
const DEF={temp:'C',rain:'mm',clock:'24',th:{uv:3,wind:50,vis:1,aqi:51}};
const saved=store.get('wx-settings',{});
const S={...DEF,...saved,th:{...DEF.th,...(saved.th||{})}};
S.th.aqi=S.th.aqi>=151?151:S.th.aqi>=101?101:51; // air quality is chosen from 3 levels: AQI 51 / 101 / 151
let places=store.get('wx-places',[]);
let cur=places[0]||null, data=null, status='idle', openDay=-1, hourKey='';
const savePlaces=()=>store.set('wx-places',places);
const saveSettings=()=>store.set('wx-settings',S);
const pid=p=>`${(+p.lat).toFixed(2)},${(+p.lon).toFixed(2)}`;

/* ---------- formatting ---------- */
const hh=n=>String(n).padStart(2,'0');
// Formatting helpers: temperature units, rain / snow amounts and 12h / 24h clock, all driven by the settings.
const fmtT=c=>(S.temp==='K'?Math.round(c+273.15)+'K':S.temp==='F'?Math.round(c*9/5+32)+'°':Math.round(c)+'°');
const fmtRain=mm=>{
  if(S.rain==='in'){const v=mm/25.4;return (v<.005?'0':v.toFixed(2))+'in'}
  return (mm<.05?'0':mm>=10?Math.round(mm):mm.toFixed(1))+'mm';
};
const fmtSnow=cm=>S.rain==='in'?((cm/2.54)<.05?'0':(cm/2.54).toFixed(1))+'in':(cm<.05?'0':cm>=10?Math.round(cm):cm.toFixed(1))+'cm';
// Open-Meteo's `precipitation` is rain + showers + melted snow. Snowfall is given in cm (7 cm of snow = 10 mm of water).
// Here it is split into the part that falls as rain and the part that falls as snow.
function kindOf(pct,total,snowCm){
  const sw=snowCm/.7,rain=Math.max(0,total-sw),hasSnow=snowCm>=.1,hasRain=rain>=.05;
  if(hasSnow&&(sw>=rain||!hasRain))return {kind:'snow',amt:fmtSnow(snowCm),kind2:hasRain?'rain':'',amt2:hasRain?fmtRain(rain):''};
  if(hasRain)return {kind:'rain',amt:fmtRain(rain),kind2:hasSnow?'snow':'',amt2:hasSnow?fmtSnow(snowCm):''};
  return {kind:pct>0?'rain':'dry',amt:fmtRain(0),kind2:'',amt2:''};
}
const iconFor=(code,day,kind)=>{const w=wxIcon(code,day);return kind==='snow'?'snow':(kind==='rain'&&w==='snow')?'rain':w};
const fmtHour=h=>S.clock==='12'?((h%12)||12)+((h%24)<12?'a':'p'):hh(h%24);
const fmtClock=iso=>{const h=+iso.slice(11,13),m=iso.slice(14,16);return S.clock==='12'?((h%12)||12)+':'+m+(h<12?'am':'pm'):hh(h)+':'+m};
const wd=date=>new Date(date+'T12:00:00Z').toLocaleDateString('en',{weekday:'short',timeZone:'UTC'});
// Local time of the forecast location. The API returns local times, so "now" is shifted by utc_offset_seconds.
const T=s=>Date.parse(s.slice(0,16)+'Z');
const nowLocal=()=>new Date(Date.now()+data.fc.utc_offset_seconds*1000).toISOString().slice(0,16);
const baseIdx=()=>{const i=data.fc.hourly.time.indexOf(nowLocal().slice(0,13)+':00');return i<0?0:i};
const ago=()=>{const m=Math.max(0,Math.round((Date.now()-data.fetchedAt)/60000));return m<1?'just now':m<60?m+' min ago':Math.round(m/60)+' h ago'};

// tickAt() prepares one point of the chart (every 2 hours); sunEvents() finds sunrise / sunset inside the visible window.
/* ---------- chart data ---------- */
function tickAt(i,label){
  const h=data.fc.hourly;
  if(h.time[i]==null||h.temperature_2m[i]==null)return null;
  const pr=h.precipitation_probability||[],pc=h.precipitation||[],sf=h.snowfall||[];
  const pct=Math.max(pr[i]||0,pr[i+1]||0),k=kindOf(pct,(pc[i]||0)+(pc[i+1]||0),(sf[i]||0)+(sf[i+1]||0));
  return {label:label??fmtHour(+h.time[i].slice(11,13)),temp:h.temperature_2m[i],t:fmtT(h.temperature_2m[i]),
    icon:iconFor(h.weather_code[i],h.is_day[i],k.kind),pct,...k};
}
function sunEvents(startMs){
  const d=data.fc.daily,out=[];
  const add=(s,up)=>{const dh=(T(s)-startMs)/36e5;if(dh>=0&&dh<=24)out.push({x:18+54*dh/2,label:fmtClock(s),up})};
  d.sunrise.forEach(s=>add(s,true));d.sunset.forEach(s=>add(s,false));
  return out;
}

/* ---------- render ---------- */
// Offline notice, shown above the forecast when the last refresh failed.
function renderBanner(){
  const el=$('#banner');
  el.innerHTML=status==='offline'&&data
    ?`<div class="k note">${ic('wifi')}<span><b>Offline</b><br><span class="g">Updated ${ago()}</span></span></div>`:'';
}
function renderHeader(){
  const n=$('#hdr-name'),t=$('#hdr-time');if(!n||!data)return;
  n.textContent=cur.name;
  t.textContent=status==='loading'?'updating':fmtClock(nowLocal());
}
// Big card: current temperature, condition icon and the scrollable 24 h chart that starts at the current hour.
function renderHero(){
  const el=$('#hero');
  if(!cur){el.innerHTML=`<div class="k note">${ic('loc')}<span><b>Pick a place</b><br><span class="g">Search a city or postcode, or tap the arrow to use your location.</span></span></div>`;return}
  if(!data){
    el.innerHTML=status==='offline'
      ?`<div class="k note">${ic('wifi')}<span><b>Can’t load the forecast</b><br><span class="g">Check your connection.</span></span><button class="k s on" id="retry"><b>Retry</b></button></div>`
      :`<div class="k hero"><div class="skel" role="img" aria-label="Loading"></div></div>`;
    $('#retry')?.addEventListener('click',refresh);return;
  }
  const h=data.fc.hourly,c=data.fc.current,base=baseIdx();
  const ticks=range(13).map(i=>tickAt(base+2*i,i?null:'now')).filter(Boolean);
  el.innerHTML=`<div class="k hero">`
    +`<div class="mid"><span class="big d">${fmtT(c.temperature_2m)}</span>${ic(wxIcon(c.weather_code,c.is_day),'i o',56)}</div>`
    +chartHtml(ticks,sunEvents(T(h.time[base])),'Next 24 hours: temperature, weather, rain chance and amount')+`</div>`;
  wireCue(el);renderHeader();
}
// Special info: the peak (or lowest) value of UV, wind gusts, visibility and air quality in the next 24 h,
// kept only if it reaches the thresholds from the settings.
function metrics(){
  const h=data.fc.hourly,base=baseIdx(),end=base+24,out=[];
  const peak=(arr,min)=>{let bi=-1,bv=null;for(let i=base;i<end&&i<arr.length;i++){const v=arr[i];if(v==null)continue;if(bv==null||(min?v<bv:v>bv)){bv=v;bi=i}}return bi<0?null:{v:bv,at:fmtClock(h.time[bi])}};
  const uv=peak(h.uv_index),wind=peak(h.wind_gusts_10m),vis=peak(h.visibility,true);
  let aqi=null;
  if(data.aq?.hourly){const ah=data.aq.hourly,i0=Math.max(0,ah.time.indexOf(nowLocal().slice(0,13)+':00'));let bi=-1,bv=null;
    for(let i=i0;i<i0+24&&i<ah.time.length;i++){const v=ah.us_aqi[i];if(v!=null&&(bv==null||v>bv)){bv=v;bi=i}}
    if(bi>=0)aqi={v:bv,at:fmtClock(ah.time[bi])}}
  const th=S.th;
  if(uv&&uv.v>=th.uv)out.push({icon:'uv',val:Math.round(uv.v),unit:'UV',red:uv.v>=th.uv*1.5,msg:`UV index peaks at ${uv.at}`});
  if(wind&&wind.v>=th.wind)out.push({icon:'wind',val:Math.round(wind.v),unit:'km/h',red:wind.v>=th.wind*1.4,msg:`Wind gusts up to ${Math.round(wind.v)} km/h around ${wind.at}`});
  if(vis&&vis.v/1000<th.vis)out.push({icon:'eye',val:(vis.v/1000).toFixed(1),unit:'km',red:vis.v/1000<th.vis/2,msg:`Visibility drops to ${(vis.v/1000).toFixed(1)} km around ${vis.at}`});
  if(aqi&&aqi.v>=th.aqi)out.push({icon:'air',val:Math.round(aqi.v),unit:'AQI',red:aqi.v>=th.aqi*1.5,msg:`Air quality index peaks at ${aqi.v} around ${aqi.at}`});
  return out;
}
// Info tiles. Shows "All normal" when no value reaches its threshold. Tapping a tile explains it.
function renderTiles(){
  const el=$('#tiles');
  if(!data){el.innerHTML='';return}
  const m=metrics();
  el.innerHTML=m.length
    ?`<div class="tiles">`+m.map((t,i)=>`<button class="k t" data-i="${i}" aria-label="${esc(t.msg)}">${ic(t.icon,'i o'+(t.red?' r':''))}<b class="d${t.red?' r':''}">${t.val}</b><span>${t.unit}</span></button>`).join('')+`</div>`
    :`<div class="k note">${ic('ok')}<span><b>All normal</b><br><span class="g">UV, wind, visibility, air</span></span></div>`;
  $$('.t',el).forEach(b=>b.addEventListener('click',()=>toast(m[+b.dataset.i].msg)));
}
// One row of the 7-day list (tomorrow to day 7). Tapping a row expands it into that day's hourly chart.
function dayHtml(i){
  const d=data.fc.daily,pct=d.precipitation_probability_max[i]??0;
  const k=kindOf(pct,d.precipitation_sum[i]||0,(d.snowfall_sum&&d.snowfall_sum[i])||0);
  const col=k.kind==='snow'?'':k.kind==='dry'?' g':' b';
  const desc=`${wd(d.time[i])}, ${pct}% ${k.kind==='snow'?'snow':'rain'}, ${k.amt}${k.amt2?' and '+k.amt2+(k.kind2==='snow'?' snow':' rain'):''}`;
  return `<div class="k day" data-i="${i}"><button class="row" aria-expanded="false" aria-label="${esc(desc)}, show hours">`
    +`<span class="dn">${wd(d.time[i])}</span>${ic(iconFor(d.weather_code[i],1,k.kind),'i o',26)}`
    +`<b class="d n r">${fmtT(d.temperature_2m_max[i])}</b><b class="d n">${fmtT(d.temperature_2m_min[i])}</b><i class="sp"></i>`
    +`<b class="d${col}">${pct}%</b><b class="d${col} mm">${k.amt}</b></button>`
    +`<div class="exp"><div class="expin"></div></div></div>`;
}
function dayChart(i){
  const h=data.fc.hourly,date=data.fc.daily.time[i],s=h.time.indexOf(date+'T00:00');
  if(s<0)return '';
  const ticks=range(13).map(k=>tickAt(s+2*k,fmtHour(2*k))).filter(Boolean);
  return chartHtml(ticks,sunEvents(T(date+'T00:00')),`${wd(date)}: temperature, weather, rain chance and amount`);
}
function renderDays(){
  const el=$('#days');
  if(!data){el.innerHTML='';return}
  el.innerHTML=range(Math.min(7,data.fc.daily.time.length-1)).map(k=>dayHtml(k+1)).join('');
  if(openDay>=0){const d=$(`.day[data-i="${openDay}"]`,el);if(d)expand(d,openDay,false)}
}
function expand(el,i,scroll=true){
  const inn=$('.expin',el);
  if(!inn.firstChild){inn.innerHTML=dayChart(i);wireCue(inn)}
  el.classList.add('open');$('.row',el).setAttribute('aria-expanded','true');openDay=i;
  if(scroll)setTimeout(()=>el.scrollIntoView({block:'nearest',behavior:'smooth'}),320);
}
function collapse(el){el.classList.remove('open');$('.row',el).setAttribute('aria-expanded','false')}
$('#days').addEventListener('click',e=>{
  const row=e.target.closest('.row');if(!row)return;
  const el=row.closest('.day'),i=+el.dataset.i,was=el.classList.contains('open');
  $$('.day.open').forEach(collapse);openDay=-1;
  if(!was)expand(el,i);
});

// A saved-place chip: tap to open, press and hold to open the places editor.
function chip(p,on){
  const b=document.createElement('button');b.className='k s chip'+(on?' on':'');b.textContent=p.name;b.title=p.name;
  let t,lp=false;
  b.addEventListener('pointerdown',()=>{lp=false;t=setTimeout(()=>{lp=true;openPage('places')},550)});
  ['pointerup','pointerleave','pointercancel'].forEach(ev=>b.addEventListener(ev,()=>clearTimeout(t)));
  b.addEventListener('click',()=>{if(lp){lp=false;return}setPlace(p)});
  b.addEventListener('contextmenu',e=>e.preventDefault());
  return b;
}
function renderChips(){
  const el=$('#chips');el.innerHTML='';
  places.forEach(p=>el.append(chip(p,p===cur)));
  if(cur&&!places.includes(cur))el.append(chip(cur,true));
  const add=document.createElement('button');add.className='k s';add.textContent='+';add.setAttribute('aria-label','Save this place');add.onclick=savePlace;
  el.append(add);
}
function renderAll(){renderBanner();renderHero();renderTiles();renderDays();renderChips();hourKey=data?nowLocal().slice(0,13):''}

/* ---------- data ---------- */
// Switch place: show cached data right away (if any), then refresh in the background.
function setPlace(p){
  cur=p;openDay=-1;
  const c=store.get('wx:'+pid(p),null);
  data=c;status=c?'idle':'loading';
  renderAll();$('#scroll').scrollTo(0,0);refresh();
}
// Download a new forecast. On failure the cached one stays visible and the offline notice appears.
async function refresh(){
  if(!cur)return;const p=cur;status='loading';renderHeader();
  if(!data)renderHero();
  try{
    const d=await fetchForecast(p);store.set('wx:'+pid(p),d);
    if(cur!==p)return;data=d;status='ok';
  }catch{
    if(cur!==p)return;status='offline';
  }
  renderAll();
}
// Save the active place (the "+" chip).
function savePlace(){
  if(!cur)return toast('Pick a place first');
  if(places.some(p=>pid(p)===pid(cur))){toast('Already saved');return}
  const p={name:cur.name,sub:cur.sub||'',lat:cur.lat,lon:cur.lon};
  places.push(p);cur=p;savePlaces();renderChips();toast(`${p.name} saved. Hold a place to edit.`);
}
// "Use my location": browser GPS, then a place name from api.js.
async function locate(){
  if(!navigator.geolocation)throw new Error('unsupported');
  const pos=await new Promise((res,rej)=>navigator.geolocation.getCurrentPosition(res,rej,{timeout:12000,maximumAge:300000}));
  const lat=+pos.coords.latitude.toFixed(4),lon=+pos.coords.longitude.toFixed(4);
  let name='Current location',sub='GPS';
  try{const n=await reverseName(lat,lon);if(n){name=n.name;sub=n.sub}}catch{}
  return {name,sub,lat,lon};
}
async function useLocation(){
  toast('Locating…');
  try{const p=await locate();if(stack.includes('search'))closePage();setPlace(places.find(x=>pid(x)===pid(p))||p);$('#toast').hidden=true}
  catch{toast('Location unavailable. Allow location access or search instead.')}
}

// Small message above the dock, optionally with an action button (e.g. Undo).
/* ---------- toast ---------- */
let tt;
function toast(msg,act){
  const el=$('#toast');
  el.innerHTML=`<span>${esc(msg)}</span>`+(act?`<button class="r" id="t-act"><b>${esc(act.label)}</b></button>`:'');
  el.hidden=false;
  if(act)$('#t-act').onclick=()=>{act.fn();el.hidden=true};
  clearTimeout(tt);tt=setTimeout(()=>el.hidden=true,act?5000:2600);
}

/* ---------- pages (Android back button closes them) ---------- */
// Pages are stacked; opening one adds a browser-history entry, so Android's back button closes the top page.
const stack=[];
const setTb=()=>document.documentElement.style.setProperty('--tb',stack.length?'24px':'calc(var(--dock) + 12px)');
function openPage(id){
  if(stack.includes(id))return;
  stack.push(id);const pgEl=$('#pg-'+id);pgEl.style.zIndex=20+stack.length;pgEl.hidden=false;history.pushState({p:id},'');setTb();
  if(id==='search'){$('#s-in').value='';renderResults('');setTimeout(()=>$('#s-in').focus(),30)}
  if(id==='places')renderPlaces();
  if(id==='settings')syncSettings();
}
const closePage=()=>{if(stack.length)history.back()};
addEventListener('popstate',()=>{
  const id=stack.pop();
  if(id){$('#pg-'+id).hidden=true;if(id==='search')$('#s-in').blur();if(id==='places'){renderChips()}}
  setTb();
});
addEventListener('keydown',e=>{if(e.key==='Escape')closePage()});

// City / postcode search with a dropdown. Starts after 3 characters and waits 250 ms after typing.
/* ---------- search ---------- */
let sTimer,sCtl;
function resRow(inner,sub,i){return `<button class="k u" data-i="${i}"><span class="tx"><b>${inner}</b><small>${esc(sub)}</small></span></button>`}
function renderResults(q,list,msg){
  const el=$('#s-res');
  let h=`<button class="k u" id="s-gps">${ic('loc')}<span class="tx"><b>Use current location</b><small>GPS</small></span></button>`;
  if(list)h+=list.map((p,i)=>{
    const lq=q.toLowerCase(),pc=p.postcodes.find(c=>c.toLowerCase().startsWith(lq));
    const nm=p.name.toLowerCase().startsWith(lq)?`<span class="r">${esc(p.name.slice(0,q.length))}</span>${esc(p.name.slice(q.length))}`:esc(p.name);
    return resRow(pc?`<span class="r">${esc(pc.slice(0,q.length))}</span>${esc(pc.slice(q.length))} ${esc(p.name)}`:nm,pc?`Postcode · ${p.sub}`:p.sub,i);
  }).join('');
  if(msg)h+=`<p class="l">${esc(msg)}</p>`;
  el.innerHTML=h;
  $('#s-label').textContent=q.length>=3?`Results for “${q}”`:'Search a city or postcode';
  $('#s-gps').onclick=useLocation;
  $$('[data-i]',el).forEach(b=>b.onclick=()=>{const p=list[+b.dataset.i];closePage();setPlace({name:p.name,sub:p.sub,lat:p.lat,lon:p.lon});toast('Tap + to save this place')});
}
$('#s-in').addEventListener('input',()=>{
  clearTimeout(sTimer);const q=$('#s-in').value.trim();
  if(q.length<3){renderResults(q);return}
  sTimer=setTimeout(async()=>{
    sCtl?.abort();sCtl=new AbortController();
    try{const r=await geocode(q,sCtl.signal);renderResults(q,r,r.length?'':'No match. Try the city name or a postcode.')}
    catch(e){if(e.name!=='AbortError')renderResults(q,[],'Search needs a connection.')}
  },250);
});

/* ---------- places editor ---------- */
// Places editor: rename (tap the name), reorder (drag the dots), remove (with Undo).
function renderPlaces(){
  const el=$('#p-list');
  el.innerHTML=places.length?places.map((p,i)=>`<div class="k u prow" data-i="${i}"><span class="grip" aria-label="Drag to reorder ${esc(p.name)}" role="img">${ic('grip','i',28)}</span><span class="tx"><input value="${esc(p.name)}" maxlength="24" aria-label="Name of ${esc(p.name)}"><small>${esc(i?p.sub||'':'Opens first')}</small></span><button class="z sm" data-rm aria-label="Remove ${esc(p.name)}">${ic('x','i o',22)}</button></div>`).join('')
    :`<p class="l">No saved places yet. Search a city and tap + to save it.</p>`;
  $('#st-count')&&($('#st-count').textContent=places.length+' ›');
}
$('#p-list').addEventListener('change',e=>{
  const row=e.target.closest('.prow');if(!row)return;const p=places[+row.dataset.i];
  p.name=e.target.value.trim()||p.name;e.target.value=p.name;savePlaces();renderChips();renderHeader();
});
$('#p-list').addEventListener('keydown',e=>{if(e.key==='Enter')e.target.blur?.()});
$('#p-list').addEventListener('click',e=>{
  const rm=e.target.closest('[data-rm]');if(!rm)return;
  const i=+rm.closest('.prow').dataset.i,[p]=places.splice(i,1);savePlaces();renderPlaces();renderChips();
  toast(`${p.name} removed`,{label:'Undo',fn:()=>{places.splice(i,0,p);savePlaces();renderPlaces();renderChips()}});
});
$('#p-list').addEventListener('pointerdown',e=>{
  const g=e.target.closest('.grip');if(!g)return;
  const list=$('#p-list'),row=g.closest('.prow'),rows=[...list.children],i0=rows.indexOf(row),y0=e.clientY;
  const rects=rows.map(r=>r.getBoundingClientRect());
  e.preventDefault();g.setPointerCapture(e.pointerId);row.classList.add('drag');
  const mv=ev=>{row.style.transform=`translateY(${ev.clientY-y0}px)`};
  const up=ev=>{
    g.removeEventListener('pointermove',mv);g.removeEventListener('pointerup',up);g.removeEventListener('pointercancel',up);
    row.classList.remove('drag');row.style.transform='';
    const c=rects[i0].top+rects[i0].height/2+(ev.clientY-y0);
    let i1=rects.findIndex(r=>c<r.top+r.height);if(i1<0)i1=rows.length-1;
    if(i1!==i0){const [m]=places.splice(i0,1);places.splice(i1,0,m);savePlaces();renderChips()}
    renderPlaces();
  };
  g.addEventListener('pointermove',mv);g.addEventListener('pointerup',up);g.addEventListener('pointercancel',up);
});
$('#p-add').onclick=async()=>{
  toast('Locating…');
  try{const p=await locate();if(!places.some(x=>pid(x)===pid(p)))places.push(p);savePlaces();renderPlaces();renderChips();toast(`${p.name} added`)}
  catch{toast('Location unavailable. Allow location access first.')}
};
$('#p-back').onclick=$('#p-done').onclick=closePage;

// Settings: units and the thresholds for the info tiles. Everything is saved immediately.
/* ---------- settings ---------- */
// Each slider states its own direction and what the value means, so "above" and "below" can't be mixed up.
const TH={
  uv:{f:v=>v+' or higher',s:v=>v<3?'low':v<6?'moderate':v<8?'high':v<11?'very high':'extreme'},
  wind:{f:v=>v+' km/h or more',s:v=>v<40?'breezy':v<62?'strong wind':v<89?'gale':'storm'},
  vis:{f:v=>'below '+v+' km',s:v=>v<=1?'fog':v<=4?'mist':'haze'}
};
function syncSettings(){
  $$('.seg[data-k]').forEach(s=>$$('.c',s).forEach(b=>b.classList.toggle('on',S[s.dataset.k]===b.dataset.v)));
  for(const k in TH){const i=$('#th-'+k);i.value=S.th[k];paint(i,k)}
  $$('#aqi-seg .c').forEach(b=>b.classList.toggle('on',+b.dataset.v===S.th.aqi));
  $('#st-count').textContent=places.length+' ›';
}
function paint(i,k){i.style.setProperty('--p',((i.value-i.min)/(i.max-i.min)*100)+'%');$('#v-'+k).textContent=TH[k].f(+i.value);$('#s-'+k).textContent=TH[k].s(+i.value)}
$$('.seg[data-k]').forEach(s=>s.addEventListener('click',e=>{
  const b=e.target.closest('.c');if(!b)return;S[s.dataset.k]=b.dataset.v;saveSettings();syncSettings();if(cur)renderAll();
}));
for(const k in TH)$('#th-'+k).addEventListener('input',e=>{S.th[k]=+e.target.value;paint(e.target,k);saveSettings();if(data)renderTiles()});
$('#aqi-seg').addEventListener('click',e=>{const b=e.target.closest('.c');if(!b)return;S.th.aqi=+b.dataset.v;saveSettings();syncSettings();if(data)renderTiles()});
$('#st-back').onclick=closePage;
$('#st-places').onclick=()=>openPage('places');
// Start-up: connect buttons, keep the scroll area clear of the dock, show the first saved place,
// refresh when the app comes back to the foreground, and register the service worker for offline use.
/* ---------- wiring ---------- */
$$('[data-ic]').forEach(e=>e.innerHTML=ic(e.dataset.ic,'i o',+e.dataset.sz||28));
$('#btn-settings').onclick=()=>openPage('settings');
$('#btn-search').onclick=()=>openPage('search');
$('#btn-loc').onclick=useLocation;
$('#s-close').onclick=closePage;
// keep the scroll area clear of the dock, whatever its height (chips can wrap to more rows)
new ResizeObserver(()=>document.documentElement.style.setProperty('--dock',$('#dock').offsetHeight+'px')).observe($('#dock'));

renderAll();
if(cur)setPlace(cur);
setInterval(()=>{
  if(!data)return;
  if(nowLocal().slice(0,13)!==hourKey){renderAll()}else renderHeader();
  if(Date.now()-data.fetchedAt>15*60000&&status!=='loading')refresh();
},30000);
document.addEventListener('visibilitychange',()=>{if(!document.hidden&&cur&&(!data||Date.now()-data.fetchedAt>10*60000))refresh()});
addEventListener('online',()=>{if(cur)refresh()});
if('serviceWorker' in navigator){
  const had=!!navigator.serviceWorker.controller;
  addEventListener('load',()=>navigator.serviceWorker.register('./sw.js').catch(()=>{}));
  // a new version took over: offer a reload instead of waiting for the next launch
  navigator.serviceWorker.addEventListener('controllerchange',()=>{if(had)toast('Update ready',{label:'Reload',fn:()=>location.reload()})});
}
