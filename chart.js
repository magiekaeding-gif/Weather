// chart.js: builds the dotted chart of the 24 h card and of the expanded days, as an SVG string.
// Per column of dots: 2 red base dots + one more red dot per degree above the lowest temperature, topped by a
// white dot. Below the chart: time, weather icon, rain / snow chance and amount for every 2-hour tick.
import {IC} from './icons.js';
const PITCH=6, PER=9, TOP=84; // dot grid: 6 px pitch, 9 columns between two 2-hour ticks, highest dot row at y=84
const COL={rain:'#4a6bff',snow:'#fff',dry:'#9a9a9a'}; // rain blue, snow white, dry gray
const DOT=4.2;                 // every dot (red and white) has the same size
// Catmull-Rom interpolation between neighbouring tick values (smooth between ticks)
const interp=(v,i,u)=>{
  const p0=v[Math.max(0,i-1)],p1=v[i],p2=v[i+1],p3=v[Math.min(v.length-1,i+2)];
  return .5*((2*p1)+(-p0+p2)*u+(2*p0-5*p1+4*p2-p3)*u*u+(-p0+3*p1-3*p2+p3)*u*u*u);
};
// ticks: [{label,t,temp,icon,pct,kind,amt,kind2,amt2}] every 2 h, suns: [{x,label,up}]
export function chartHtml(ticks,suns,aria){
  const n=ticks.length,W=18+54*(n-1)+30,xs=ticks.map((_,i)=>18+54*i);
  const ts=ticks.map(t=>t.temp),minD=Math.round(Math.min(...ts));
  // one column of dots every 6 px. One dot per degree: the lowest degree has 2 red dots + the white top dot,
  // every degree above adds one more red dot underneath the white one.
  const cols=(n-1)*PER+1,rows=[];
  for(let c=0;c<cols;c++){
    const i=Math.min(n-2,Math.floor(c/PER)),u=(c-i*PER)/PER;
    rows.push(3+Math.max(0,Math.round(interp(ts,i,u))-minD));
  }
  const BASE=TOP+PITCH*(Math.max(...rows)-1);
  let red='',white='';
  rows.forEach((r,c)=>{
    const x=18+PITCH*c;
    red+=`M${x} ${BASE}V${BASE-PITCH*(r-2)-.05}`;      // r-1 red dots, exactly one per 6 px
    white+=`M${x} ${BASE-PITCH*(r-1)}h.01`;             // the top dot
  });
  const two=ticks.some(t=>t.amt2),H=BASE+120+(two?16:0),y0=suns.length?0:60; // no sun symbol in this window: drop the empty band above the chart
  let s=`<svg width="${W}" height="${H-y0}" viewBox="0 ${y0} ${W} ${H-y0}" role="img" aria-label="${aria}">`;
  s+=`<path d="${red}" fill="none" stroke="#ff2e36" stroke-width="${DOT}" stroke-linecap="round" stroke-dasharray=".01 ${PITCH-.01}"/>`;
  s+=`<path d="${white}" fill="none" stroke="#fff" stroke-width="${DOT}" stroke-linecap="round"/>`;
  for(const e of suns){
    const sx=e.x.toFixed(1),chev=e.up?`M${e.x-6} 55l6-6 6 6`:`M${e.x-6} 49l6 6 6-6`;
    s+=`<path d="M${e.x-12} 42a12 12 0 0 1 24 0M${e.x-20} 42h40${chev}" class="i o"/><path d="M${sx} 64V${BASE+2}" class="i" style="stroke-dasharray:.1 6;stroke-width:2"/>`;
    s+=`<text x="${sx}" y="18" class="d" font-size="13" fill="#fff" text-anchor="middle">${e.label}</text>`;
  }
  s+='<g class="d" font-size="13" fill="#fff" text-anchor="middle">'+ticks.map((t,i)=>`<text x="${xs[i]}" y="${BASE-PITCH*(rows[i*PER]-1)-12}">${t.t}</text>`).join('')+'</g>';
  s+='<g class="d" font-size="11" fill="#9a9a9a" text-anchor="middle">'+ticks.map((t,i)=>`<text x="${xs[i]}" y="${BASE+24}">${t.label}</text>`).join('')+'</g>';
  s+=ticks.map((t,i)=>`<g class="i o" style="color:#fff" transform="translate(${xs[i]-12} ${BASE+34}) scale(.86)">${IC[t.icon]}</g>`).join('');
  s+='<g class="d" text-anchor="middle">'+ticks.map((t,i)=>`<text x="${xs[i]}" y="${BASE+76}" font-size="13" fill="${COL[t.kind]}">${t.pct}%</text><text x="${xs[i]}" y="${BASE+93}" font-size="11" fill="${COL[t.kind]}">${t.amt}</text>`+(t.amt2?`<text x="${xs[i]}" y="${BASE+109}" font-size="11" fill="${COL[t.kind2]}">+${t.amt2}</text>`:'')).join('')+'</g>';
  s+='</svg>';
  return `<div class="chart" tabindex="0">${s}</div><div class="cue" aria-hidden="true"></div>`;
}
// Scroll cue: the dots stay fixed, the lit (white) section slides like paper behind holes.
export function wireCue(root){
  root.querySelectorAll('.chart').forEach(ch=>{
    const cue=ch.nextElementSibling;if(!cue)return;
    const upd=()=>{
      const w=ch.scrollWidth||1,a=ch.scrollLeft/w*100,b=a+ch.clientWidth/w*100;
      cue.style.setProperty('--a',a.toFixed(1)+'%');cue.style.setProperty('--b',Math.min(100,b).toFixed(1)+'%');
    };
    ch.addEventListener('scroll',upd,{passive:true});upd();
    new ResizeObserver(upd).observe(ch);
  });
}
