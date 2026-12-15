import {relevantUpdates} from './google-updates.js';
import {validDate} from './gsc/dates.js';
import {SITE,displayMetric,changeLabel} from './gsc/report.js';
import {updateComparisonWindows} from './gsc/update-comparison.js';

export const timingNote='Google Search Console · Web search · Pacific dates. Timing alone cannot establish cause. Check seasonality, demand and site changes.';
export const metricHeaders=['Period','Dates','Clicks','vs. before','Impressions','CTR','Avg. position'];
export const moverHeaders=['Page or search term','Before','Period','Change'];
const count=n=>n.toLocaleString('en-US');
const sign=n=>(n>0?'+':'')+count(n);
const range=(start,end)=>start+' – '+end;

function validPair(data,phase) {
  const p=phase.selection;
  if (data?.site!==SITE || !validDate(data.availableThrough) || data.availableThrough<p.end ||
      !['start','end','priorStart','priorEnd'].every(k=>data.period?.[k]===p[k])) return false;
  const days=new Set(data.daily.map(row=>row.keys[0]).filter(validDate));
  const complete=(start,end)=>[...days].filter(d=>d>=start && d<=end).length===phase.days;
  return complete(p.start,p.end) && complete(p.priorStart,p.priorEnd) &&
    [data.current,data.previous].every(row=>[row?.clicks,row?.impressions].every(n=>Number.isFinite(n)&&n>=0));
}

function movers(data,kind) {
  const rows=[];
  for (const {key,current,previous} of data.comparisons?.[kind] || []) {
    if (!key || !Number.isFinite(current?.clicks) || !Number.isFinite(previous?.clicks)) continue;
    const delta=current.clicks-previous.clicks;
    if (!delta) continue;
    const page=kind==='pages';
    if (page && !key.startsWith(SITE)) continue;
    const label=page?key.slice(SITE.length-1):key;
    rows.push({label,href:page?key:null,delta,cells:[label,count(previous.clicks),count(current.clicks),sign(delta)]});
  }
  rows.sort((a,b)=>a.delta-b.delta || a.label.localeCompare(b.label));
  return [...rows.filter(r=>r.delta<0).slice(0,3),...rows.filter(r=>r.delta>0).reverse().slice(0,1)];
}

function metric(label,start,end,row,baseline) {
  return [label,range(start,end),count(row.clicks),baseline?changeLabel(row.clicks,baseline.clicks,'clicks'):'—',
    count(row.impressions),displayMetric(row.ctr,'ctr'),displayMetric(row.position,'position')];
}

async function compare(phase,get) {
  const label=phase.key==='during'?'During':'After';
  try {
    const data=await get('/api/analytics/search?'+new URLSearchParams(phase.selection));
    if (!validPair(data,phase)) throw Error();
    const {current,previous,coverage}=data;
    const capped=['pages','queries'].filter(k=>coverage?.[k] &&
      Math.max(coverage[k].current,coverage[k].previous)>=coverage.limit);
    return {...phase,label,current,previous,pages:movers(data,'pages'),queries:movers(data,'queries'),
      note:'Clicks on matched rows only. Missing rows are excluded.'+(capped.length?' Row limit reached for '+capped.join(' and ')+'.':'')};
  } catch {
    return {...phase,label,error:label+' comparison unavailable or incomplete for '+range(phase.start,phase.end)+'. Retry the review.'};
  }
}

function suggestions(phase) {
  if (!phase) return [];
  const {current,previous,pages,queries}=phase;
  const page=pages.find(r=>r.delta<0),query=queries.find(r=>r.delta<0);
  const actions=[];
  if (page) actions.push(['Check the largest page loss','Inspect '+page.label+' in Search Console for indexing, canonical selection and recent edits. Compare its queries with last year before rewriting.']);
  if (query) actions.push(['Check search intent','Filter Search Console to “'+query.label+'” and confirm which URL lost clicks. Compare competing results with the answer on that page.']);
  if (current.clicks<previous.clicks) {
    const worse=Number.isFinite(current.position)&&Number.isFinite(previous.position)&&current.position>previous.position;
    actions.push([worse?'Investigate lost visibility':'Investigate the click decline',worse?
      'Compare rankings and impressions by device and page type. Check release dates and crawl issues before choosing a fix.':
      'Separate impression losses from lower click-through rates. Review titles and snippets where rankings held steady.']);
  } else actions.push(['Protect gains','Check which pages held or gained clicks. Keep successful sections intact while testing changes elsewhere.']);
  actions.push(['Measure the result','Record each change date. Recheck clicks, impressions, CTR and position over the next '+phase.days+' finalized days against the same baseline.']);
  return actions;
}

export async function monthlyUpdates(period,latest,get,signal) {
  let updates;
  try {
    const feed=await get('/api/analytics/google-updates');
    updates=relevantUpdates(feed.updates,period.start,period.end);
  } catch {return {message:'Google update history unavailable. Retry the review before drawing conclusions.',events:[]};}
  const events=[];
  for (const update of updates) {
    if (signal?.aborted) break;
    const windows=updateComparisonWindows(update,latest);
    const phases=[];
    for (const phase of windows.phases) {
      if (signal?.aborted) break;
      phases.push(await compare(phase,get));
    }
    const rows=[],warnings=[];
    let prior;
    for (const phase of phases) {
      if (phase.error) {warnings.push(phase.error);continue;}
      const {selection,previous,current}=phase;
      const key=JSON.stringify([selection.priorStart,selection.priorEnd,previous.clicks,previous.impressions,previous.ctr,previous.position]);
      if (key!==prior) rows.push(metric(prior?'Matched before':'Before',selection.priorStart,selection.priorEnd,previous));
      prior=key;
      rows.push(metric(phase.label+(phase.early?' (early)':''),phase.start,phase.end,current,previous));
    }
    const usable=phases.filter(p=>!p.error);
    const focus=usable.at(-1);
    const timeline=update.status+' · '+(update.start?range(update.start,update.end || 'ongoing'):update.announced);
    const message=[warnings.length && windows.message==='All three periods are complete.'?'':windows.message,...warnings].filter(Boolean).join(' ');
    const summary=usable.map(p=>p.label+(p.early?' (early)':'')+' vs. before    '+sign(p.current.clicks-p.previous.clicks)+' clicks').join('     /     ');
    events.push({...update,phases,rows,timeline,message,summary,actions:suggestions(focus),basis:focus?.label});
  }
  return {events,message:events.length?'':'No Google ranking updates listed for this month.'};
}
