// Builds the dotted temperature / sun / weather / rain chart as an SVG string.
import {IC} from './icons.js';
const cr=(P,k=.2)=>{
  let d=`M${P[0][0]} ${P[0][1]}`;
  for(let i=0;i<P.length-1;i++){
    const a=P[i-1]||P[i],b=P[i],c=P[i+1],e=P[i+2]||c;
    d+=` C${(b[0]+(c[0]-a[0])*k).toFixed(1)} ${(b[1]+(c[1]-a[1])*k).toFixed(1)} ${(c[0]-(e[0]-b[0])*k).toFixed(1)} ${(c[1]-(e[1]-b[1])*k).toFixed(1)} ${c[0]} ${c[1]}`;
  }
  return d;
};
// ticks: [{label,t,temp,icon,pct,mm,dry}] every 2 h, suns: [{x,label,up}]
export function chartHtml(ticks,suns,aria){
  const n=ticks.length,W=18+54*(n-1)+30;
  const ts=ticks.map(t=>t.temp),mn=Math.min(...ts),span=Math.max(Math.max(...ts)-mn,6),k=36/span;
  const xs=ticks.map((_,i)=>18+54*i);
  const P=ticks.map((t,i)=>[xs[i],+(140-(t.temp-mn)*k).toFixed(1)]);
  const cv=cr(P),last=xs[n-1];
  let s=`<svg width="${W}" height="272" viewBox="0 0 ${W} 272" role="img" aria-label="${aria}">`;
  s+=`<path d="${cv} L${last} 154 L18 154Z" fill="url(#dp)"/><path d="${cv}" class="i" style="stroke-dasharray:.1 8;stroke-width:4"/>`;
  for(const e of suns){
    const sx=e.x.toFixed(1),chev=e.up?`M${e.x-6} 55l6-6 6 6`:`M${e.x-6} 49l6 6 6-6`;
    s+=`<path d="M${e.x-12} 42a12 12 0 0 1 24 0M${e.x-20} 42h40${chev}" class="i o"/><path d="M${sx} 64V154" class="i" style="stroke-dasharray:.1 6;stroke-width:2"/>`;
    s+=`<text x="${sx}" y="18" class="d" font-size="13" fill="#fff" text-anchor="middle">${e.label}</text>`;
  }
  s+='<g class="d" font-size="13" fill="#fff" text-anchor="middle">'+ticks.map((t,i)=>`<text x="${xs[i]}" y="${P[i][1]-13}">${t.t}</text>`).join('')+'</g>';
  s+='<g class="d" font-size="11" fill="#9a9a9a" text-anchor="middle">'+ticks.map((t,i)=>`<text x="${xs[i]}" y="176">${t.label}</text>`).join('')+'</g>';
  s+=ticks.map((t,i)=>`<g class="i o" style="color:#fff" transform="translate(${xs[i]-12} 186) scale(.86)">${IC[t.icon]}</g>`).join('');
  s+='<g class="d" text-anchor="middle">'+ticks.map((t,i)=>{const c=t.dry?'#9a9a9a':'#4a6bff';return `<text x="${xs[i]}" y="228" font-size="13" fill="${c}">${t.pct}%</text><text x="${xs[i]}" y="245" font-size="11" fill="${c}">${t.mm}</text>`}).join('')+'</g>';
  s+='</svg>';
  return `<div class="chart" tabindex="0">${s}</div><div class="cue" aria-hidden="true"><i></i></div>`;
}
// Moves the dotted scroll cue with the chart.
export function wireCue(root){
  root.querySelectorAll('.chart').forEach(ch=>{
    const cue=ch.nextElementSibling?.querySelector('i');if(!cue)return;
    const upd=()=>{const w=ch.scrollWidth||1;cue.style.width=Math.min(100,ch.clientWidth/w*100)+'%';cue.style.left=ch.scrollLeft/w*100+'%'};
    ch.addEventListener('scroll',upd,{passive:true});upd();
    new ResizeObserver(upd).observe(ch);
  });
}
