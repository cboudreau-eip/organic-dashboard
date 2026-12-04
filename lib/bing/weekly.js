// Match the exact query / URL returned by Bing. Do not merge distinct pages or terms.
export function weeklyComparison(rows,date,baseline) {
 const current=new Map(rows.filter(r=>r.date===date).map(r=>[r.key,r]));
 const prior=new Map(rows.filter(r=>r.date===baseline).map(r=>[r.key,r]));
 const available=current.size>0&&prior.size>0;
 return {available,currentCount:current.size,priorCount:prior.size,rows:[...new Set([...current.keys(),...prior.keys()])].map(key=>{
  const now=current.get(key)||null,before=prior.get(key)||null;
  const comparable=available&&now!==null&&before!==null;
  const clicks=comparable?now.clicks-before.clicks:null;
  return {key,current:now,prior:before,clicks,percent:comparable&&before.clicks>0?clicks/before.clicks*100:null,
   impressions:comparable?now.impressions-before.impressions:null,
   ctr:comparable&&now.ctr!=null&&before.ctr!=null?(now.ctr-before.ctr)*100:null,
   position:comparable&&now.position!=null&&before.position!=null?before.position-now.position:null,
   status:!available?'unavailable':!before?'current-only':!now?'prior-only':clicks>0?'gaining':clicks<0?'losing':'unchanged'};
 })};
}
export function weeklyBaseline(date,mode) {
 return new Date(Date.parse(date+'T00:00:00Z')-(mode==='year'?364:7)*86400000).toISOString().slice(0,10);
}
export function filterWeeklyRows(rows,{search='',status='all',sort='gains'}={}) {
 const filtered=rows.filter(r=>r.key.toLowerCase().includes(search.trim().toLowerCase())&&(status==='all'||r.status===status));
 return filtered.sort((a,b)=>{
  if(sort==='current')return (b.current?.clicks??-1)-(a.current?.clicks??-1)||a.key.localeCompare(b.key);
  if(a.clicks==null&&b.clicks!=null)return 1;
  if(b.clicks==null&&a.clicks!=null)return -1;
  return (sort==='losses'?1:-1)*((a.clicks??0)-(b.clicks??0))||a.key.localeCompare(b.key);
 });
}
