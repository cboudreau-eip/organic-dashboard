import { monthlyUpdates } from './monthly-updates.js';
import { reviewPeriods, measureSource, summarizeSnapshot, sources } from './monthly-review.js';

import { analyzeMonth, candidateFor } from './monthly-analysis.js';

const optional = async task => {
  try { return await task(); } catch { return null; }
};

async function snapshots(id, periods, get) {
  const semrush = id==='semrush';
  const url = semrush?'/api/semrush/snapshots':'/api/otterly/reports';
  const first = await get(url);
  const history = [...(semrush?first.snapshots:first.history)];
  if (semrush) {
    let page = first;
    while (page.hasMore && page.snapshots.length) {
      page = await get(url+'?offset='+history.length);
      history.push(...page.snapshots);
    }
  }
  const end = entry=>semrush?entry.summary.end:entry.period_end;
  history.sort((a,b)=>end(b).localeCompare(end(a)));
  return Promise.all(periods.map(async range=>{
    const entry = history.find(r=>end(r)>=range.start && end(r)<=range.end);
    if (!entry) return {issue:semrush?'No saved rankings in this month':'No match in the latest 90 saved reports'};
    const result = await optional(async ()=>{
      const data = !semrush && first.report?.id===entry.id?first:await get(url+'?id='+encodeURIComponent(entry.id));
      const payload = semrush?data.snapshot.payload:data.report.payload;
      const snapshot = summarizeSnapshot(id,payload,range);
      if (snapshot?.end!==end(entry)) return null;
      if (range===periods[0]) snapshot.candidate=await optional(()=>candidateFor(id,payload));
      return snapshot;
    });
    return result || {issue:'Saved report unavailable or scope could not be verified'};
  }));
}

// A failed source or baseline must never discard the rest of a review.
export async function loadReview(month,{request=fetch,now=new Date(),onProgress=()=>{},signal}={}) {
  const periods = reviewPeriods(month,now);
  async function get(url) {
    const timeout = AbortSignal.timeout(245000);
    const response = await request(url,{cache:'no-store',signal:signal?AbortSignal.any([signal,timeout]):timeout});
    if (!response.ok) throw Error('Report unavailable');
    return response.json();
  }
  const data = {};
  const jobs = {
    posthog:async ()=>{
      const reports = [];
      for (const range of periods) {
        if (signal?.aborted) break;
        reports.push(await optional(()=>get('/api/analytics/monthly?month='+range.month+(reports.length?'':'&pages=1'))));
      }
      data.traffic=data.conversion=reports;
    },
    google:async ()=>{
      data.google=[];
      for (const compare of ['previous','year']) {
        if (signal?.aborted) break;
        data.google.push(await optional(()=>get('/api/analytics/search?mode=month&month='+month+'&compare='+compare)));
      }
      const latest=data.google.find(d=>d?.availableThrough)?.availableThrough;
      data.updates=await monthlyUpdates(periods[0],latest,get,signal);
    },
    bing:async ()=>{data.bing=await get('/api/analytics/bing');},
    leads:async ()=>{data.leads=await get('/api/analytics/datorama/periods');},
    semrush:async ()=>{data.semrush=await snapshots('semrush',periods,get);},
    otterly:async ()=>{data.otterly=await snapshots('otterly',periods,get);}
  };
  let done=0;
  await Promise.all(Object.values(jobs).map(async job=>{
    await optional(job);
    onProgress(++done,Object.keys(jobs).length);
  }));
  signal?.throwIfAborted();
  const sections = Object.keys(sources).map(id=>{
    try { return measureSource(id,data[id],periods); }
    catch { return measureSource(id,null,periods); }
  });
  const current = data.traffic?.[0];
  const pages = current?.start===periods[0].start && current?.end===periods[0].end ? current.pages:null;
  const snapshotsBySource = ['semrush','otterly'].map(id=>({
    name:id==='semrush'?'Semrush':'Otterly',
    results:data[id] || periods.map(()=>({issue:'Source unavailable · check access and retry'}))
  }));
  const report={month,periods,sections,pages,snapshots:snapshotsBySource,generatedAt:new Date().toISOString()};
  // Keep all original scorecards usable even when optional analysis inputs fail.
  const analysis=await optional(()=>analyzeMonth(report,data.google?.[0]));
  return {...report,analysis,updates:data.updates || {events:[],message:'Google update analysis unavailable. Retry the review.'}};
}
