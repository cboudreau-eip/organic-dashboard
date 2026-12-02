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
export function bingPeriod(rows,days=28) {
  if(!rows.length)return null;
  const end=rows.at(-1).date;
  const start=days==='all'?rows[0].date:new Date(Date.parse(end+'T00:00:00Z')-(Number(days)-1)*86400000).toISOString().slice(0,10);
  const daily=rows.filter(row=>row.date>=start&&row.date<=end);
  const expected=Math.round((Date.parse(end)-Date.parse(start))/86400000)+1;
  const clicks=daily.reduce((n,r)=>n+r.clicks,0),impressions=daily.reduce((n,r)=>n+r.impressions,0);
  return {start,end,daily,missing:expected-daily.length,clicks,impressions,ctr:impressions?clicks/impressions:null};
}
