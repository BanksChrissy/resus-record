// Local calculations only. No tools here enter a clinical record.
const factors = {kg:1,lb:0.45359237,cm:1,in:2.54,mcg:1,mg:1000,g:1000000,mL:1,L:1000};
export const groups = [['kg','lb'],['°C','°F'],['cm','in'],['mcg','mg','g'],['mL','L']];
const decimal = value => /^-?(?:\d+\.?\d*|\.\d+)$/.test(String(value).trim()) && Number.isFinite(+value);
export function convert(value,from,to){
 if(!decimal(value)||!groups.some(g=>g.includes(from)&&g.includes(to)))return null;
 const temp=from.startsWith('°');
 if(!temp && +value<0)return null;
 const n=from===to?+value:temp?(from==='°C'?+value*9/5+32:(+value-32)*5/9):+value*factors[from]/factors[to];
 return Number.isFinite(n)?n:null;
}
export function drip(volume,minutes,factor){
 if(![volume,minutes,factor].every(x=>decimal(x)&&+x>0)||![10,15,20,60].includes(+factor))return null;
 const rate=volume*60/minutes,drops=volume*factor/minutes;
 return Number.isFinite(rate)&&Number.isFinite(drops)?{rate,drops}:null;
}
export function display(n){
 return Number.isFinite(n)?String(+n.toPrecision(8)):'—';
}
export function strokeFilter(score,glucose,mode){
 if(mode!=='Adult'||!Number.isInteger(score)||score<1||score>9||!decimal(glucose)||+glucose<60||+glucose>400)return '';
 return score>=5?'LVO':'Stroke';
}
export function distance(a,b){
 if(![a,b].every(p=>p&&Number.isFinite(p.lat)&&Number.isFinite(p.lng)&&Math.abs(p.lat)<=90&&Math.abs(p.lng)<=180))return null;
 const rad=Math.PI/180;
 const h=Math.sin((a.lat-b.lat)*rad/2)**2+Math.cos(a.lat*rad)*Math.cos(b.lat*rad)*Math.sin((a.lng-b.lng)*rad/2)**2;
 return 3958.76*2*Math.asin(Math.min(1,Math.sqrt(h)));
}
export function match(text,query){
 const fold=v=>String(v).normalize('NFKD').replace(/[\u0300-\u036f]/g,'').toLowerCase().replace(/[^a-z0-9]+/g,'');
 const flat=fold(text);
 return query.trim().split(/\s+/).every(s=>flat.includes(fold(s)));
}
export function sourcePages(row){
 if(!row?.source?.startsWith('SNHD')||row.supplemental)return [];
 if(Array.isArray(row.pages))return row.pages;
 return (row.source.split(/\bp(?:p)?\.\s*/).at(1)?.match(/\d+/g)||[]).map(Number);
}
export function expiryDays(iso,now=new Date()){
 if(!/^\d{4}-\d{2}-\d{2}$/.test(iso))return null;
 const then=Date.parse(iso+'T00:00:00Z');
 if(!Number.isFinite(then)||new Date(then).toISOString().slice(0,10)!==iso)return null;
 return (then-Date.UTC(now.getFullYear(),now.getMonth(),now.getDate()))/86400000;
}
export function calendarFile(cert,now=new Date()){
 if(expiryDays(cert.date,now)===null)throw Error('Check the date.');
 const title=String(cert.name).replace(/[\r\n]/g,' ').replace(/[\\;,]/g,'\\$&');
 const stamp=now.toISOString().replace(/[-:]/g,'').replace(/\.\d+Z/,'Z');
 const day=cert.date.replaceAll('-','');
 const lines=['BEGIN:VCALENDAR','VERSION:2.0','PRODID:-//Clinical Workstation//Certification//EN','BEGIN:VEVENT',
  'UID:'+String(cert.id).replace(/[^a-zA-Z0-9-]/g,'')+'@clinical-workstation.local','DTSTAMP:'+stamp,'DTSTART;VALUE=DATE:'+day,
  'SUMMARY:Renew '+title,'BEGIN:VALARM','ACTION:DISPLAY','DESCRIPTION:Credential expires in 30 days','TRIGGER:-P30D','END:VALARM','END:VEVENT','END:VCALENDAR'];
 return lines.join('\r\n')+'\r\n';
}
