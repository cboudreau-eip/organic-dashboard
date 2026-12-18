import {sessionRows} from '../posthog/conversions.js';
import {shiftDate} from '../gsc/report.js';
import {inventoryEntry,pageKey} from '../research/inventory.js';
import {rankPages,readPublicPage,pageText} from '../otterly/content-sources.js';

export const validPath=p=>typeof p==='string'&&p.length<=1000&&/^\/(?:[a-zA-Z0-9%_~!$&()+,;=:@.-]+\/)*$/.test(p)&&new URL(p,'https://www.medicarefaq.com').pathname===p;
export function deviceQuery(p,{start,end}){
  if(!validPath(p))throw Error('Invalid page');
  const rows=sessionRows(start,end,p,'America/New_York',true,true);
  return {kind:'HogQLQuery',query:'SELECT entry_device,count(),countIf(zip_events>0 AND first_zip>=first_view),countIf(interactions>0) FROM ('+rows+') GROUP BY entry_device LIMIT 20'};
}
export function inspect(p,doc){
  const url='https://www.medicarefaq.com'+p;
  const page=inventoryEntry(url,doc);
  if(page.status!=='read'||page.url!==pageKey(url)||!page.title||!page.headings.length)throw Error('Page unavailable');
  const {html}=doc;
  const text=pageText(html);
  const modified=text.match(/\bUpdated(?: on)?\s*:?\s*([A-Za-z]+ \d{1,2},? 20\d\d)/i)?.[1]||
    html.match(/["']dateModified["']\s*:\s*["'](\d{4}-\d{2}-\d{2})/)?.[1];
  const description=(html.match(/<meta\b[^>]*>/gi)||[]).find(tag=>/name=["']description["']/i.test(tag))?.match(/content=(["'])(.*?)\1/i)?.[2];
  return {title:page.title,h1:page.headings[0],headings:page.headings.slice(1,7),description:description?.slice(0,300),
    modified:modified&&Number.isFinite(Date.parse(modified))?new Date(modified).toISOString().slice(0,10):null,
    zip:/\b(?:enter|submit|provide|type in|use)\s+(?:your |a )?zip(?: code)?\b/i.test(text),
    comparison:page.headings.some(h=>/compar|side.by.side/i.test(h)),canonical:page.canonical};
}
export async function linkChecks(p,urls,read=readPublicPage){
  const target='https://www.medicarefaq.com'+p;
  const topic=p.replaceAll('-',' ').replace(/\b(top|best|how|blog|guide|explained|compare|costs?|reviews?|insurance|202[0-9])\b/gi,' ');
  const partD=/part d\b|prescription drug|drug plans/i.test(topic);
  const candidates=rankPages(topic,urls.filter(u=>pageKey(u)!==pageKey(target)&&
    (!partD||/part-d\b|prescription-drug|drug-plans|pdp\b/i.test(new URL(u).pathname)))).slice(0,4);
  const results=await Promise.allSettled(candidates.map(async url=>{
    const page=inventoryEntry(url,await read(url));
    if(page.status!=='read'||page.url===pageKey(target)||!page.title)return null;
    return {url:page.url,title:page.title,linked:page.links.includes(pageKey(target)),limited:page.links.length===100};
  }));
  return results.flatMap(r=>r.value?[r.value]:[]);
}
export function findings(x,page,period,search,links,devices,external){
  const year=page.title.match(/\b20\d{2}\b/)?.[0];
  const obsolete=term=>year&&[...term.matchAll(/\b20\d{2}\b/g)].some(m=>m[0]<year);
  const age=page.modified?Math.floor((Date.parse(period.end)-Date.parse(page.modified))/86400000):null;
  const recent=age!==null&&age>=-1&&age<28;
  const terms=(search?.terms||[]).filter(r=>r.keys[0]&&!obsolete(r.keys[0])&&/\b(compare|best|cost|plans?|rates?|reviews?|premium|switch|vs|price|quote|apply)\b/i.test(r.keys[0]))
    .sort((a,b)=>b.impressions-a.impressions).slice(0,5).map(r=>({term:r.keys[0],clicks:r.clicks,impressions:r.impressions,position:r.position}));
  const days=(search?.daily||[]).filter(r=>page.modified&&r.keys[0]>page.modified);
  const clicks=days.reduce((a,r)=>a+r.clicks,0);
  const actions=[];
  if(page.canonical&&page.canonical!==pageKey('https://www.medicarefaq.com'+x.p))actions.push('Check the canonical URL before editing. It points to '+page.canonical+'.');
  if(recent)actions.push('Keep the current title and introduction. Recheck after '+shiftDate(page.modified,28)+' when Google has finalized 28 full days after the update. Compare clicks and ZIP rate with the preceding 28 days, allowing for enrollment seasonality.');
  if(x.q&&obsolete(x.q.term))actions.push('Exclude “'+x.q.term+'” from the rewrite brief. The live title already targets '+year+'.');
  const term=terms[0];
  if(term)actions.push('Track “'+term.term+'” in Search Console. '+(page.comparison?'Check whether the existing comparison answers this query before adding a section.':'Check the opening answer and headings against this query before expanding the page.'));
  const source=links.find(l=>!l.linked&&!l.limited);
  if(source)actions.push('Review “'+source.title+'” for a contextual link to this page. No matching link appeared in the inspected content. Add one only where the reader would benefit.');
  if(x.category==='Protect')actions.push('Compare entrances by search engine before changing the form. Separate traffic loss from a change in the ZIP submission rate.');
  if(x.category==='Create'&&!obsolete(x.q.term))actions.push(page.comparison?'Check the existing comparison for gaps before commissioning a separate resource.':x.next);
  if(!recent&&x.category==='Improve'&&x.q&&!obsolete(x.q.term)&&!term)actions.push(x.next);
  actions.push(page.zip?'Keep the existing ZIP prompt as the control. Test a different button label only after checking that the form opens and submits on mobile and desktop.':'Check the live ZIP form on mobile and desktop. No explicit ZIP invitation was detected in the inspected text. Verify placement before adding another prompt.');
  const valid=devices?.results?.filter(([d,s,z,i])=>[s,z,i].every(n=>Number.isSafeInteger(n)&&n>=0)&&s>=z&&s>=i);
  const confirmed=valid?.reduce((a,r)=>a+r[1],0)===x.s&&valid?.reduce((a,r)=>a+r[2],0)===x.z;
  const large=confirmed?valid.filter(r=>r[1]>=100).sort((a,b)=>a[2]/a[1]-b[2]/b[1]):[];
  const low=large[0],high=large.at(-1);
  if(large.length>1&&high[2]/high[1]-low[2]/low[1]>.01){
    actions.push('Start the form check on '+low[0]+'. Its ZIP rate was '+(100*low[2]/low[1]).toFixed(1)+'% versus '+(100*high[2]/high[1]).toFixed(1)+'% on '+high[0]+'. Differences in audience can also explain this gap.');
  }
  const themes=['pharmacy','formulary','deductible','premium','copay','annual cost','enrollment','eligibility','network'];
  const headings=page.headings.join(' ').toLowerCase();
  const topic=themes.find(t=>!headings.includes(t)&&external?.sources?.some(s=>s.text.slice(0,250).toLowerCase().includes(t)));
  if(topic)actions.push('Compare the external excerpts mentioning “'+topic+'” with the article. The opening headings do not name this topic. Check the full text before deciding whether to add anything.');
  return {page,period,actions,terms,links,recent,googleDays:days.length,clicks,
    devices:confirmed?valid:null,
    external:external?.sources?.slice(0,4).map(({title,url,text})=>({title,url,text:text.slice(0,250)}))||[],
    baseline:{s:x.s,z:x.z,t:x.t,y:x.y,category:x.category,bing:x.bing,keywords:x.keywords,q:x.q}};
}
