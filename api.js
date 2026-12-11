/**
 * api.js: everything that talks to the internet.
 *
 * Weather data comes from Open-Meteo (https://open-meteo.com), a free service without API key that
 * republishes the forecast models of national weather services. Instead of using one model, the app asks
 * for several independent ones in a single request and shows their AVERAGE:
 *   DWD ICON (Germany), ECMWF IFS (Europe), NOAA GFS (USA), Météo-France, UK Met Office, GEM (Canada).
 * Averaging independent models usually beats any single one, because their individual errors partly cancel out.
 *
 * Also used here:
 *   - Open-Meteo Air Quality API (US AQI)
 *   - Open-Meteo Geocoding API (search by city name or postcode)
 *   - BigDataCloud free client-side reverse geocoding (turns GPS coordinates into a place name)
 */
const FC='https://api.open-meteo.com/v1/forecast';
const AQ='https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO='https://geocoding-api.open-meteo.com/v1/search';

// Lists of models to average, best first. If Open-Meteo rejects a model name (HTTP 400) the next, safer list is
// tried, and the last (empty) list means "let Open-Meteo choose". The list that worked is remembered.
const LISTS=[
  ['icon_seamless','ecmwf_ifs','gfs_seamless','meteofrance_seamless','ukmo_seamless','gem_seamless'],
  ['icon_seamless','ecmwf_ifs025','gfs_seamless','meteofrance_seamless','ukmo_seamless','gem_seamless'],
  ['icon_seamless','ecmwf_ifs025','gfs_seamless'],
  []
];
const ALL=[...new Set(LISTS.flat())];

const get=async(u,signal)=>{
  const r=await fetch(u,{signal});
  if(!r.ok){const e=new Error('HTTP '+r.status);e.status=r.status;throw e}
  return r.json();
};

/* ---------- search ---------- */

// City or postcode -> list of places ({name, sub, lat, lon, postcodes})
export async function geocode(q,signal){
  const j=await get(`${GEO}?name=${encodeURIComponent(q)}&count=8&language=en&format=json`,signal);
  return (j.results||[]).map(x=>({
    name:x.name,
    sub:[x.admin1,x.country].filter(Boolean).join(', '),
    lat:+(+x.latitude).toFixed(4),lon:+(+x.longitude).toFixed(4),
    postcodes:x.postcodes||[]
  }));
}

/* ---------- averaging of several models ---------- */

// With several models, Open-Meteo names every value "<variable>_<model>" (e.g. temperature_2m_icon_seamless).
// This collects all models' arrays for one variable (a plain, unsuffixed array is also accepted).
const series=(block,name)=>[block[name],...ALL.map(m=>block[`${name}_${m}`])].filter(Array.isArray);

// Arithmetic mean per time step, ignoring models that have no value there (e.g. shorter forecast range).
const num=(block,name,n,dp)=>{
  const s=series(block,name);
  return Array.from({length:n},(_,i)=>{
    const v=s.map(a=>a[i]).filter(x=>typeof x==='number'&&isFinite(x));
    return v.length?+(v.reduce((a,b)=>a+b,0)/v.length).toFixed(dp):null;
  });
};
// Most common value; on a tie the higher (more severe) weather code wins.
const mode=v=>{
  const c=new Map();v.forEach(x=>c.set(x,(c.get(x)||0)+1));
  let best=null,bc=0;
  for(const [x,k] of c)if(k>bc||(k===bc&&x>best)){best=x;bc=k}
  return best;
};
// Weather codes can't be averaged. Take the most common one, but keep it consistent with the averaged
// precipitation: clearly wet -> choose among the precipitation codes (51+), clearly dry -> among the dry ones.
const codes=(block,name,n,precip,wet,dry)=>{
  const s=series(block,name);
  return Array.from({length:n},(_,i)=>{
    const v=s.map(a=>a[i]).filter(x=>typeof x==='number');
    if(!v.length)return null;
    const p=precip[i];let pool=v;
    if(p!=null&&p>=wet){const w=v.filter(c=>c>=51);if(w.length)pool=w}
    else if(p!=null&&p<dry){const d=v.filter(c=>c<51);if(d.length)pool=d}
    return mode(pool);
  });
};
const modeArr=(block,name,n)=>{const s=series(block,name);return Array.from({length:n},(_,i)=>{const v=s.map(a=>a[i]).filter(x=>typeof x==='number');return v.length?mode(v):null})};
const firstStr=(block,name,n)=>{const s=series(block,name);return Array.from({length:n},(_,i)=>{for(const a of s)if(typeof a[i]==='string')return a[i];return null})};

// Turns the raw multi-model response into the single-model shape the rest of the app expects.
function merge(raw){
  const H=raw.hourly,D=raw.daily,C=raw.current||{},n=H.time.length,m=D.time.length;
  const precip=num(H,'precipitation',n,2);
  const hourly={
    time:H.time,
    temperature_2m:num(H,'temperature_2m',n,1),
    precipitation_probability:num(H,'precipitation_probability',n,0),
    precipitation:precip,
    snowfall:num(H,'snowfall',n,2),
    weather_code:codes(H,'weather_code',n,precip,.3,.05),
    is_day:modeArr(H,'is_day',n),
    wind_gusts_10m:num(H,'wind_gusts_10m',n,0),
    uv_index:num(H,'uv_index',n,1),
    visibility:num(H,'visibility',n,0)
  };
  if(!hourly.temperature_2m.some(v=>v!=null))throw Object.assign(new Error('no temperature data'),{status:400});
  const dPrecip=num(D,'precipitation_sum',m,1);
  const daily={
    time:D.time,
    weather_code:codes(D,'weather_code',m,dPrecip,1,.2),
    temperature_2m_max:num(D,'temperature_2m_max',m,1),
    temperature_2m_min:num(D,'temperature_2m_min',m,1),
    precipitation_probability_max:num(D,'precipitation_probability_max',m,0),
    precipitation_sum:dPrecip,
    snowfall_sum:num(D,'snowfall_sum',m,1),
    sunrise:firstStr(D,'sunrise',m),
    sunset:firstStr(D,'sunset',m)
  };
  // current conditions: average of the models that report them, otherwise the hourly value for this hour
  const cv=name=>[C[name],...ALL.map(x=>C[`${name}_${x}`])].filter(v=>typeof v==='number');
  const hi=Math.max(0,H.time.indexOf((C.time||'').slice(0,13)+':00'));
  const t=cv('temperature_2m'),cc=cv('weather_code'),dd=cv('is_day');
  const current={
    time:C.time,
    temperature_2m:t.length?+(t.reduce((a,b)=>a+b,0)/t.length).toFixed(1):hourly.temperature_2m[hi],
    weather_code:cc.length?mode(cc):hourly.weather_code[hi],
    is_day:dd.length?mode(dd):hourly.is_day[hi]
  };
  return {utc_offset_seconds:raw.utc_offset_seconds,current,hourly,daily};
}

/* ---------- forecast ---------- */

export async function fetchForecast(p){
  const base=`latitude=${p.lat}&longitude=${p.lon}&timezone=auto`;
  const fcU=`${FC}?${base}&forecast_days=9&current=temperature_2m,weather_code,is_day`
    +`&hourly=temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,is_day,wind_gusts_10m,uv_index,visibility`
    +`&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,sunrise,sunset`;
  const aqU=`${AQ}?${base}&forecast_days=3&hourly=us_aqi`;
  const aqP=get(aqU).catch(()=>null); // air quality is optional: the app still works without it
  let start=0;try{start=Math.min(+localStorage.getItem('wx-ml')||0,LISTS.length-1)}catch{}
  let fc=null,err=null;
  for(let k=start;k<LISTS.length&&!fc;k++){
    try{
      fc=merge(await get(fcU+(LISTS[k].length?`&models=${LISTS[k].join(',')}`:'')));
      try{localStorage.setItem('wx-ml',k)}catch{}
    }catch(e){
      err=e;
      if(e.status!==400)break; // only a rejected request (bad model name) justifies trying the next list; offline or server errors don't
    }
  }
  if(!fc)throw err||new Error('no data');
  return {fc,aq:await aqP,fetchedAt:Date.now()};
}

/* ---------- GPS ---------- */

// Open-Meteo has no reverse geocoding, so "use my location" asks BigDataCloud for a place name.
export async function reverseName(lat,lon){
  const j=await get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
  const name=j.city||j.locality;
  return name?{name,sub:[j.principalSubdivision,j.countryName].filter(Boolean).join(', ')}:null;
}
