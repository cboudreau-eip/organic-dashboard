import {shiftDate} from '../gsc/report.js';
import {sessionRows} from '../posthog/conversions.js';

export const categories=['Protect','Improve','Convert','Create'];
export const weights={
  Balanced:[16,28,20,16,10,10],
  'Recent ZIPs':[10,42,12,16,10,10],
  'Search upside':[12,12,20,16,25,15],
};
export const factors=['Adjusted ZIP rate','Recent ZIP volume','Category opportunity','Shopping intent','Ranking opportunity','Search demand'];
export function windowDates(now=new Date()){
  const today=new Intl.DateTimeFormat('en-CA',{timeZone:'America/New_York',year:'numeric',month:'2-digit',day:'2-digit'}).format(now);
  return {start:shiftDate(today,-90),recent:shiftDate(today,-28),end:shiftDate(today,-1)};
}
export function zipQuery({start,end,recent}){
  const sessions=sessionRows(start,end,undefined,'America/New_York',true);
  const submitted='zip_events > 0 AND first_zip >= first_view';
  const latest="first_view >= toDateTime('"+recent+" 00:00:00','America/New_York')";
  return {kind:'HogQLQuery',query:'SELECT landing, count(), countIf('+submitted+'), countIf('+latest+'), countIf('+latest+' AND '+submitted+') FROM ('+sessions+') GROUP BY landing ORDER BY count() DESC LIMIT 5001'};
}
function path(value){
  if(typeof value!=='string'||!/^\/(?!\/)|^https?:\/\/(?:www\.)?medicarefaq\.com\//i.test(value)||/[\\\s?#]/.test(value))return null;
  try{return new URL(value,'https://www.medicarefaq.com').pathname.replace(/\/+$/,'')+'/';}catch{return null;}
}
const commercial=/\b(costs?|prices?|premiums?|rates?|quotes?|switch|buy|compare|comparison|reviews?|best|vs|enroll|apply|plans? [gnf]|medigap|supplement)\b/i;
const asset=/\b(vs|versus|calculator|chart|comparison|compare|side by side|checklist|by state|by zip|by age|reviews?)\b/i;
export function joinEvidence(post,google,bing,snapshots){
  if(!post?.results?.length||post.error||post.query_status?.complete===false||post.results.length>5000)throw Error('Incomplete session report');
  const pages=new Map();
  for(const [raw,s,z,t,y] of post.results){
    if(![s,z,t,y].every(n=>Number.isSafeInteger(n)&&n>=0)||y>t||y>z||t>s||z-y>s-t)throw Error('Invalid session counts');
    const p=path(raw);
    if(!p||!s)continue;
    const x=pages.get(p)||{p,s:0,z:0,t:0,y:0,keywords:[],queries:[],bing:null};
    x.s+=s;x.z+=z;x.t+=t;x.y+=y;
    pages.set(p,x);
  }
  for(const q of google?.rows||[]){
    const [term,url]=q.keys;
    const page=pages.get(path(url));
    if(page&&term)page.queries.push({term,clicks:q.clicks,impressions:q.impressions,position:q.position});
  }
  for(const row of bing||[]){
    const x=pages.get(path(row.key));
    if(!x)continue;
    x.bing??={clicks:0,impressions:0};
    x.bing.clicks+=row.clicks;x.bing.impressions+=row.impressions;
  }
  for(const snap of snapshots||[]){
    for(const r of snap.rows){
      const page=pages.get(path(r.landing));
      if(page&&r.position)page.keywords.push({term:r.keyword,rank:r.position,device:snap.scope.device,engine:snap.scope.engine,date:snap.end,volume:r.volume});
    }
  }
  const totals={s:0,z:0,t:0,y:0};
  for(const x of pages.values()){
    for(const k of Object.keys(totals))totals[k]+=x[k];
    x.queries.sort((a,b)=>b.impressions-a.impressions);
    x.keywords.sort((a,b)=>a.rank-b.rank);
  }
  if(!totals.t||totals.s===totals.t||!totals.z||!totals.y)throw Error('ZIP data unavailable');
  return {pages:[...pages.values()],totals};
}
const clamp=n=>Math.min(1,Math.max(0,n));
function classify(x,baseline){
  const {p,s,z,t,y,queries,keywords,bing}=x;
  const rate=z/s,prior=(z-y)*28/62,loss=prior-y;
  const shopping=/medicare-supplement-plans|plan-[gnf]\b|medigap|supplement|switch-|part-d|plan-comparison|prescription-drug-plans|advantage-cost|open-enrollment|guaranteed-issue|silverscript|medicare-advantage-plans/.test(p);
  const target=queries.find(q=>commercial.test(q.term)&&q.impressions>=10);
  const intent=shopping||target||keywords.some(k=>commercial.test(k.term))?1: /grocery-allowance|give-back|over-the-counter/.test(p) ? .65:.2;
  const gap=queries.find(q=>asset.test(q.term)&&q.impressions>=30&&q.clicks/q.impressions<.01&&q.position>10);
  const eligible=s>=50&&z>=10&&(intent===1||z>=40);
  const near=keywords.some(k=>k.rank>=11&&k.rank<=20)||queries.some(q=>q.impressions>=30&&q.position>10&&q.position<=20&&commercial.test(q.term));
  const ctr=queries.find(q=>q.impressions>=100&&q.clicks/q.impressions<.01&&q.position<=15&&commercial.test(q.term));
  const search=near?1:ctr ? .95 : keywords.length ? .6:(queries.length||bing?.impressions) ? .35 : 0;
  let category;
  if(eligible&&((loss>=5&&loss>prior*.2)||(y>=50&&rate>.1&&t<s*28/90)))category='Protect';
  else if(eligible&&t>=150&&(rate<baseline||t>=1000))category='Convert';
  else if(gap&&s>=30&&z>=2&&(!eligible||!near&&!ctr))category='Create';
  else if(eligible&&search)category='Improve';
  else return null;
  const q=category==='Create'?gap:ctr||target||queries[0];
  const demand=Math.max(q?.impressions||0,bing?.impressions||0,...keywords.map(k=>k.volume||0));
  const opportunity={Protect:Math.max(loss/25,y/100),Improve:search,Convert:t/750,Create:(gap?.impressions||0)/400}[category];
  const values=[(z+100*baseline)/(s+100)/.20,Math.sqrt(y/65),opportunity,intent,search,Math.log1p(demand)/Math.log(1501)].map(clamp);
  const topic=q?.term||keywords[0]?.term;
  const next={
    Protect:rate&&t&&y/t>=rate?'Compare entrances by search engine and device before changing the quote form. Check lost internal links to this page.':'Check the ZIP journey on mobile and desktop, then compare lost entrances and submission rates by engine.',
    Improve:ctr?'Inspect the search result for “'+ctr?.term+'”. Test a clearer title and summary that match the answer on the page.':topic?'Check which section answers “'+topic+'”. Strengthen that answer and add a relevant internal link.':'Inspect the Bing queries for this URL and improve the section that answers the leading buying question.',
    Convert:'Test a clearly labeled local plan comparison button after the main answer. Compare ZIP sessions per 1,000 entrances against a control.',
    Create:'Check existing coverage for “'+gap?.term+'”. If missing, add a '+(/reviews?/i.test(gap?.term)?'sourced review checklist':/calculator|by age|by zip/i.test(gap?.term)?'cost worksheet':'side-by-side comparison')+' on this page before considering a new URL.'
  }[category];
  return {...x,category,loss,prior,rate,values,next,q,queries:queries.slice(0,4),keywords:keywords.slice(0,6)};
}
export function opportunities(data){
  const pool=data.pages.map(x=>classify(x,data.totals.z/data.totals.s)).filter(Boolean);
  const lists={};
  for(const [mode,w] of Object.entries(weights)){
    const sorted=pool.map(x=>{
      const points=x.values.map((v,i)=>v*w[i]*clamp(.65+x.s*.0035));
      return {p:x.p,points,score:points.reduce((a,b)=>a+b,0)};
    }).sort((a,b)=>b.score-a.score||a.p.localeCompare(b.p));
    const byPath=new Map(pool.map(x=>[x.p,x]));
    const selected=new Set(categories.flatMap(c=>sorted.filter(x=>byPath.get(x.p).category===c).slice(0,3)));
    for(const x of sorted)if(selected.size<25)selected.add(x);
    lists[mode]=sorted.filter(x=>selected.has(x));
  }
  const used=new Set(Object.values(lists).flat().map(x=>x.p));
  return {lists,items:pool.filter(x=>used.has(x.p)),totals:data.totals,checked:data.pages.length};
}
