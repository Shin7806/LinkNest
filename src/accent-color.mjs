export function normalizeHex(value){return typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value)?value.toLowerCase():null;}
const rgb=hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16));
const hex=values=>'#'+values.map(v=>Math.round(Math.max(0,Math.min(255,v))).toString(16).padStart(2,'0')).join('');
export function luminance(color){const c=rgb(color).map(v=>{v/=255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4});return c[0]*.2126+c[1]*.7152+c[2]*.0722;}
export function contrast(a,b){const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function accentInk(color){return contrast(color,'#000000')>=contrast(color,'#ffffff')?'#000000':'#ffffff';}
export function readableAccent(raw,theme){const background=theme==='light'?'#e7e9de':'#252922';if(contrast(raw,background)>=4.5)return raw;const c=rgb(raw),target=theme==='light'?0:255;for(let step=1;step<=100;step++){const color=hex(c.map(v=>v+(target-v)*step/100));if(contrast(color,background)>=4.5)return color}return theme==='light'?'#000000':'#ffffff';}
export function hsvToHex(h,s,v){s/=100;v/=100;const c=v*s,x=c*(1-Math.abs((h/60)%2-1)),m=v-c;const channels=h<60?[c,x,0]:h<120?[x,c,0]:h<180?[0,c,x]:h<240?[0,x,c]:h<300?[x,0,c]:[c,0,x];return hex(channels.map(n=>(n+m)*255));}
export function hexToHsv(color){const [r,g,b]=rgb(color).map(n=>n/255),max=Math.max(r,g,b),min=Math.min(r,g,b),d=max-min;let h=0;if(d)h=max===r?((g-b)/d)%6:max===g?(b-r)/d+2:(r-g)/d+4;return {h:(h*60+360)%360,s:max?d/max*100:0,v:max*100};}
