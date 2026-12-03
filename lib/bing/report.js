export const BING_SITE = 'https://medicarefaq.com/';
export function bingDate(value) {
  const match = typeof value === 'string' && /^\/Date\((-?\d+)([+-]\d{4})?\)\/$/.exec(value);
  if (!match) throw new Error('Invalid Bing date');
  const offset = match[2] ? (Number(match[2].slice(1,3))*60+Number(match[2].slice(3)))*(match[2][0]==='-'?-1:1) : 0;
  const date=new Date(Number(match[1])+offset*60000);
  if(!Number.isFinite(date.getTime()))throw new Error('Invalid Bing date');
  return date.toISOString().slice(0,10);
}
function count(value) {if(!Number.isFinite(value)||value<0)throw new Error('Invalid Bing metric');return value;}
export function normalizeBingRows(rows,detail=false) {
  if(!Array.isArray(rows))throw new Error('Invalid Bing response');
  const seen=new Set();
  return rows.map(row=>{
    const date=bingDate(row.Date), key=detail?row.Query:'';
    if(detail&&(typeof key!=='string'||!key))throw new Error('Invalid Bing dimension');
    const id=JSON.stringify([date,key]);if(seen.has(id))throw new Error('Duplicate Bing rows');seen.add(id);
    const clicks=count(row.Clicks),impressions=count(row.Impressions);
    return {date,key,clicks,impressions,ctr:impressions?clicks/impressions:null,
      position:detail&&Number.isFinite(row.AvgImpressionPosition)&&row.AvgImpressionPosition>=0?row.AvgImpressionPosition:null};
  }).sort((a,b)=>a.date.localeCompare(b.date)||b.clicks-a.clicks);
}
const DAY=86400000;
const shift=(date,days)=>new Date(Date.parse(date+'T00:00:00Z')+days*DAY).toISOString().slice(0,10);
function priorYear(date) {
  const [year,month,day]=date.split('-').map(Number);
  return new Date(Date.UTC(year-1,month-1,Math.min(day,new Date(Date.UTC(year-1,month,0)).getUTCDate()))).toISOString().slice(0,10);
}
export function bingRange(rows,start,end) {
  const daily=rows.filter(row=>row.date>=start&&row.date<=end);
  const expected=Math.round((Date.parse(end)-Date.parse(start))/DAY)+1;
  const clicks=daily.reduce((n,r)=>n+r.clicks,0),impressions=daily.reduce((n,r)=>n+r.impressions,0);
  return {start,end,daily,expected,missing:expected-daily.length,clicks:daily.length?clicks:null,impressions:daily.length?impressions:null,ctr:impressions?clicks/impressions:null};
}
export function bingPeriod(rows,days=28) {
  if(!rows.length)return null;
  const end=rows.at(-1).date;
  const start=days==='all'?rows[0].date:new Date(Date.parse(end+'T00:00:00Z')-(Number(days)-1)*86400000).toISOString().slice(0,10);
  return bingRange(rows,start,end);
}
export function bingComparison(rows,days=28,mode='previous') {
  const current=bingPeriod(rows,days);
  if(!current||days==='all'||mode==='none')return null;
  const previous=mode==='year'?bingRange(rows,priorYear(current.start),priorYear(current.end)):bingRange(rows,shift(current.start,-current.expected),shift(current.start,-1));
  const complete=!current.missing&&!previous.missing;
  const changes=Object.fromEntries(['clicks','impressions','ctr'].map(key=>[key,!complete||current[key]==null||previous[key]==null?null:key==='ctr'?(current[key]-previous[key])*100:previous[key]===0?null:(current[key]-previous[key])/previous[key]*100]));
  const byDate=new Map(rows.map(r=>[r.date,r]));
  const points=Array.from({length:Math.max(current.expected,previous.expected)},(_,i)=>{
    const currentDate=i<current.expected?shift(current.start,i):null,previousDate=i<previous.expected?shift(previous.start,i):null;
    return {currentDate,previousDate,current:byDate.get(currentDate)?.clicks??null,previous:byDate.get(previousDate)?.clicks??null};
  });
  return {current,previous,complete,changes,points};
}
