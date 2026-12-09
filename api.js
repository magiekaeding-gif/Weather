// Open-Meteo: free, no API key. Geocoding also accepts postal codes.
const FC='https://api.open-meteo.com/v1/forecast';
const AQ='https://air-quality-api.open-meteo.com/v1/air-quality';
const GEO='https://geocoding-api.open-meteo.com/v1/search';
const get=async(u,signal)=>{const r=await fetch(u,{signal});if(!r.ok)throw new Error('HTTP '+r.status);return r.json()};

export async function geocode(q,signal){
  const j=await get(`${GEO}?name=${encodeURIComponent(q)}&count=8&language=en&format=json`,signal);
  return (j.results||[]).map(x=>({
    name:x.name,
    sub:[x.admin1,x.country].filter(Boolean).join(', '),
    lat:+(+x.latitude).toFixed(4),lon:+(+x.longitude).toFixed(4),
    postcodes:x.postcodes||[]
  }));
}

export async function fetchForecast(p,model='auto'){
  const base=`latitude=${p.lat}&longitude=${p.lon}&timezone=auto`;
  const mq=model&&model!=='auto'?`&models=${model}`:'';
  const fcU=`${FC}?${base}&forecast_days=9&current=temperature_2m,weather_code,is_day`
    +`&hourly=temperature_2m,precipitation_probability,precipitation,snowfall,weather_code,is_day,wind_gusts_10m,uv_index,visibility`
    +`&daily=weather_code,temperature_2m_max,temperature_2m_min,precipitation_probability_max,precipitation_sum,snowfall_sum,sunrise,sunset`;
  const aqU=`${AQ}?${base}&forecast_days=3&hourly=us_aqi`;
  // Air quality is optional: the app still works if it fails.
  const aqP=get(aqU).catch(()=>null);
  try{
    const fc=await get(fcU+mq);
    return {fc,aq:await aqP,fetchedAt:Date.now(),model};
  }catch(e){
    // a manually chosen model can be unavailable for a place: fall back to the automatic mix
    if(!mq)throw e;
    const fc=await get(fcU);
    return {fc,aq:await aqP,fetchedAt:Date.now(),model:'auto',fellBack:true};
  }
}

// Open-Meteo has no reverse geocoding, so GPS names come from BigDataCloud's free client endpoint.
export async function reverseName(lat,lon){
  const j=await get(`https://api.bigdatacloud.net/data/reverse-geocode-client?latitude=${lat}&longitude=${lon}&localityLanguage=en`);
  const name=j.city||j.locality;
  return name?{name,sub:[j.principalSubdivision,j.countryName].filter(Boolean).join(', ')}:null;
}
