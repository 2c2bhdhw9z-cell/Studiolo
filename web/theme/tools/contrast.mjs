import fs from 'fs';
const css = fs.readFileSync(new URL('../tokens.css', import.meta.url), 'utf8') // run: node web/theme/tools/contrast.mjs;
function block(sel){ const i = css.indexOf(sel); const s = css.indexOf('{', i), e = css.indexOf('}', s); const o={}; for (const m of css.slice(s+1,e).matchAll(/(--st-[\w-]+):\s*([^;]+);/g)) o[m[1]]=m[2].trim(); return o; }
const lum = h => { h=h.replace('#',''); const c=[0,2,4].map(i=>parseInt(h.slice(i,i+2),16)/255).map(v=>v<=0.03928?v/12.92:((v+0.055)/1.055)**2.4); return 0.2126*c[0]+0.7152*c[1]+0.0722*c[2]; };
const cr = (a,b) => { const [x,y]=[lum(a),lum(b)].sort((p,q)=>q-p); return (x+0.05)/(y+0.05); };
const themes = { day: block('[data-theme="day"] {'), lamplight: block('[data-theme="lamplight"] {') };
const acc = { day:{}, lamplight:{} };
for (const m of css.matchAll(/^\[data-accent="(\w+)"\] \{ --st-accent: (#\w+); --st-accent-ink: (#\w+)/gm)) acc.day[m[1]]=[m[2],m[3]];
for (const m of css.matchAll(/^\[data-theme="lamplight"\]\[data-accent="(\w+)"\] \{ --st-accent: (#\w+); --st-accent-ink: (#\w+)/gm)) acc.lamplight[m[1]]=[m[2],m[3]];
const day0 = css.match(/:root,\n\[data-accent="lapis"\] \{ --st-accent: (#\w+); --st-accent-ink: (#\w+)/); acc.day.lapis=[day0[1],day0[2]];
const lam0 = css.match(/\[data-theme="lamplight"\],\n\[data-theme="lamplight"\]\[data-accent="lapis"\] \{ --st-accent: (#\w+); --st-accent-ink: (#\w+)/); acc.lamplight.lapis=[lam0[1],lam0[2]];
let fails=0; const out=[];
for (const [t,v] of Object.entries(themes)) {
  const surf=['--st-surface','--st-surface-2','--st-surface-3'];
  const inks=['--st-ink','--st-ink-2','--st-ink-3','--st-danger','--st-warn','--st-ok','--st-info'];
  const rows=[];
  for (const i of inks) rows.push(i.replace('--st-','')+': '+surf.map(s=>{const r=cr(v[i],v[s]); if(r<4.5){fails++;} return r.toFixed(2)}).join(' / '));
  for (const [a,[bg,ink]] of Object.entries(acc[t])) rows.push(`accent ${a}: ink-on-accent ${cr(ink,bg).toFixed(2)}; as text on surfaces ${surf.map(s=>{const r=cr(bg,v[s]); if(r<4.5)fails++; return r.toFixed(2)}).join(' / ')}`) , cr(ink,bg)<4.5&&fails++;
  rows.push(`cornice-ink on cornice ${cr(v['--st-cornice-ink'],v['--st-cornice']).toFixed(2)}; titlebar-ink on titlebar ${cr(v['--st-titlebar-ink'],v['--st-titlebar']).toFixed(2)}; line-strong on surface ${cr(v['--st-line-strong'],v['--st-surface']).toFixed(2)}; ink on wall ${cr(v['--st-ink'],v['--st-wall']).toFixed(2)}`);
  out.push(`## ${t} (values: surface / surface-2 / surface-3)\n`+rows.join('\n'));
}
console.log(out.join('\n\n')); console.log('FAILS', fails);
