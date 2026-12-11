// icons.js: the dotted icon set (weather, info tiles, interface).
// Every icon is drawn on a 28x28 grid and gets its dotted look from the CSS classes .i (stroke) and .o (dots).
// wxIcon() translates an Open-Meteo weather code (WMO) into one of the weather icons.
const CLD='<path d="M7 20a4.5 4.5 0 0 1-.5-9 7 7 0 0 1 13.5 1 4 4 0 0 1-.5 8z"/>';
const UP='<g transform="translate(0 -3)">'+CLD+'</g>';
const rays=Array.from({length:8},(_,a)=>`<circle cx="${(14+10.5*Math.cos(a*Math.PI/4)).toFixed(1)}" cy="${(14+10.5*Math.sin(a*Math.PI/4)).toFixed(1)}" r="1.4"/>`).join('');
export const IC={
uv:'<circle cx="14" cy="14" r="4" fill="currentColor" stroke="none"/><circle cx="14" cy="14" r="10"/>',
wind:'<path d="M3 10h14c4 0 4-6 0-6M3 18h18c4 0 4 6 0 6"/>',
eye:'<path d="M2 14c5-9 19-9 24 0c-5 9-19 9-24 0"/><circle cx="14" cy="14" r="2" fill="currentColor" stroke="none"/>',
air:'<g fill="currentColor" stroke="none"><circle cx="7" cy="9" r="2"/><circle cx="16" cy="6" r="1.5"/><circle cx="21" cy="13" r="3"/><circle cx="11" cy="15" r="2.5"/><circle cx="18" cy="22" r="2"/><circle cx="6" cy="22" r="1.5"/></g>',
cfg:'<path d="M3 8h22M3 14h22M3 20h22"/><g fill="currentColor" stroke="none"><circle cx="10" cy="8" r="3.5"/><circle cx="19" cy="14" r="3.5"/><circle cx="8" cy="20" r="3.5"/></g>',
loc:'<path d="M5 23L14 4l9 19-9-5z"/>',
x:'<path d="M6 6l16 16M22 6L6 22"/>',
back:'<path d="M17 4l-9 10 9 10"/>',
ok:'<path d="M5 15l6 6 12-13"/>',
wifi:'<path d="M3 11a16 16 0 0 1 22 0M7 16a10 10 0 0 1 14 0M11 21a4 4 0 0 1 6 0M4 4l20 20"/>',
edit:'<path d="M5 23l1.5-6L19 4.5 23.5 9 11 21.5zM16 7.5l4.5 4.5"/>',
grip:'<g fill="currentColor" stroke="none"><circle cx="9" cy="7" r="2"/><circle cx="19" cy="7" r="2"/><circle cx="9" cy="14" r="2"/><circle cx="19" cy="14" r="2"/><circle cx="9" cy="21" r="2"/><circle cx="19" cy="21" r="2"/></g>',
cloud:CLD,
sun:'<circle cx="14" cy="14" r="5.5"/><g fill="currentColor" stroke="none">'+rays+'</g>',
moon:'<path d="M22 17.5A10 10 0 1 1 10.5 5.5a8 8 0 0 0 11.5 12z"/>',
partly:'<circle cx="9" cy="9" r="3.5"/><g transform="translate(5 5) scale(.8)">'+CLD+'</g>',
rain:UP+'<path d="M9 21l-1.5 4M14 21l-1.5 4M19 21l-1.5 4" style="stroke-dasharray:.1 2.6"/>',
snow:UP+'<g fill="currentColor" stroke="none"><circle cx="9" cy="22" r="1.6"/><circle cx="14" cy="22" r="1.6"/><circle cx="19" cy="22" r="1.6"/><circle cx="11.5" cy="26" r="1.6"/><circle cx="16.5" cy="26" r="1.6"/></g>',
storm:UP+'<path d="M15 16l-4 5h5l-4 6" style="stroke-dasharray:.1 3"/>',
bolt:'<path d="M16 2L7 15h7l-3 11 10-14h-7z" style="stroke-dasharray:.1 4"/>'
};
export const ic=(n,c='i o',sz=28)=>`<svg width="${sz}" height="${sz}" viewBox="0 0 28 28" class="${c}" aria-hidden="true">${IC[n]}</svg>`;
// WMO weather code -> icon name
export function wxIcon(code,day=1){
  if(code===0||code===1) return day?'sun':'moon';
  if(code===2) return day?'partly':'cloud';
  if(code===3||code===45||code===48) return 'cloud';
  if(code>=51&&code<=67) return 'rain';
  if((code>=71&&code<=77)||code===85||code===86) return 'snow';
  if(code>=80&&code<=82) return 'rain';
  if(code>=95) return 'storm';
  return 'cloud';
}
