import {test} from 'node:test';
import assert from 'node:assert/strict';
import {reviewPeriods, measureSource, comparison, summarizeSnapshot} from '../lib/monthly-review.js';
import {loadReview} from '../lib/monthly-loader.js';
import {monthlyConversions,posthogMonth} from '../lib/posthog/monthly.js';
import {shiftDate} from '../lib/gsc/report.js';
import {WORKSPACE_ID,REPORT_ID} from '../lib/otterly/report.js';

const now = new Date('2026-12-14T12:00:00Z');
const periods = reviewPeriods('2026-11',now);
const daily = period=>Array.from({length:period.days},(_,i)=>({date:shiftDate(period.start,i),views:1,clicks:1,impressions:10}));
const reported=value=>({value,status:'reported'});

test('November review compares exact calendar months and rejects open months in Eastern time',()=>{
  assert.deepEqual(periods.map(p=>[p.start,p.end,p.days]),[
    ['2026-11-01','2026-11-30',30],['2026-10-01','2026-10-31',31],['2025-11-01','2025-11-30',30]]);
  assert.throws(()=>reviewPeriods('2026-12',now));
  assert.throws(()=>reviewPeriods('2026-11',new Date('2026-12-01T04:59:00Z')));
  assert.equal(reviewPeriods('2024-03',now)[1].days,29);
  assert.equal(reviewPeriods('2026-01',now)[1].month,'2025-12');
});

test('rate, position, count and zero comparisons have different meanings',()=>{
  assert.deepEqual(comparison(reported(0),reported(20),'count'),{value:-100,suffix:'%',direction:-1});
  assert.equal(comparison(reported(3),reported(0),'count'),null);
  assert.deepEqual(comparison(reported(4),reported(5),'position'),{value:-1,suffix:' places',direction:1});
  assert.equal(comparison(reported(2),reported(1),'rate').suffix,' pp');
  for (const status of ['missing','partial','check']) assert.equal(comparison({value:1,status},reported(3),'count'),null);
});

test('Datorama lead-created dates and individual metric coverage protect incomplete subtotals',()=>{
  const data={leadDataThrough:'2026-11-08',months:periods.map((p,i)=>({...p,metrics:[
    {key:'eipLeads',total:i?931:146,reportedDays:i?p.days:8,missingDays:i?0:22},
    {key:'opportunities',total:0,reportedDays:p.days,missingDays:0}]}))};
  const {rows}=measureSource('leads',data,periods);
  assert.equal(rows[0].values[0].value,146);
  assert.match(rows[0].values[0].note,/8 of 30/);
  assert.deepEqual(rows[0].changes,[null,null]);
  assert.equal(rows[1].values[0].status,'partial');
  assert.equal(rows[2].values[0].value,null);
  data.leadDataThrough='2026-11-30';
  assert.equal(measureSource('leads',data,periods).rows[1].values[0].status,'reported');
});

test('daily holes block comparisons without suppressing another complete baseline',()=>{
  const data={daily:periods.flatMap(daily).slice(0,-1)};
  const {rows,coverage}=measureSource('bing',data,periods);
  assert.deepEqual(coverage,['Reported','Reported','Partial']);
  assert.equal(rows[2].values[0].value,10);
  assert.ok(rows[0].changes[0]);
  assert.equal(rows[0].changes[1],null);
  const [p,,prior]=periods;
  const totals={clicks:30,impressions:300,ctr:0.1,position:7};
  const year={period:{...p,priorStart:prior.start,priorEnd:prior.end},current:totals,previous:totals,
    daily:[p,prior].flatMap(daily).map(d=>({keys:[d.date]})),availableThrough:p.end};
  assert.deepEqual(measureSource('google',[null,year],periods).coverage,['Reported','Unavailable','Reported']);
  year.period.priorEnd=p.end;
  assert.equal(measureSource('google',[null,year],periods).coverage[0],'Unavailable');
});

test('session cohorts flag a silent contact step separately from quote volume',()=>{
  const results=daily(periods[0]).map(({date},i)=>[date,10,2,i?0:1,i?0:1,0,0,i?0:1]);
  const conversion=monthlyConversions({results},periods[0]);
  const section=measureSource('conversion',[{...periods[0],conversion}],periods);
  assert.equal(section.coverage[0],'Check tracking');
  assert.equal(section.rows[3].values[0].value,60);
  assert.equal(section.rows[3].values[0].status,'reported');
  assert.equal(section.rows[5].values[0].value,100/60);
  assert.equal(section.rows[5].values[0].status,'check');
  assert.throws(()=>monthlyConversions({results:[results[0],results[0]]},periods[0]));
  assert.throws(()=>monthlyConversions({results:[results[0]]},periods[1]));
});

test('PostHog no-history zeroes and unavailable daily checks are not baselines',async()=>{
  const reports=periods.map((p,i)=>({...p,traffic:{views:i===2?0:60,visitors:25},engagement:{sessions:30},
    trend:i===1?null:daily(p).map(d=>({...d,views:i===2?0:2}))}));
  const section=measureSource('traffic',reports,periods);
  assert.deepEqual(section.coverage,['Reported','Partial','Unavailable']);
  assert.equal(section.rows[1].values[0].value,25);
  assert.deepEqual(section.rows[0].changes,[null,null]);
  const unavailable=await posthogMonth(periods[0],async()=>{throw Error('offline');});
  assert.equal(unavailable.traffic,null);
  assert.equal(unavailable.conversion,null);
});

test('snapshot windows stay separate and exclude other domains and later reports',()=>{
  const sem={domain:'medicarefaq.com',end:'2026-11-02',scope:{device:'mobile'},rows:[{position:null},{position:10},{position:32}]};
  assert.equal(summarizeSnapshot('semrush',sem,periods[0]).metrics['Top 10'],1);
  assert.equal(summarizeSnapshot('semrush',{...sem,end:'2026-12-01'},periods[0]),null);
  const ot={domain:'medicarefaq.com',workspaceId:WORKSPACE_ID,reportId:REPORT_ID,period:periods[0],
    summary:{mentions:45,totalPrompts:41},pages:[{url:'https://other.com',citations:17},{url:'https://www.medicarefaq.com/',citations:2}]};
  assert.equal(summarizeSnapshot('otterly',ot,periods[0]).metrics['MedicareFAQ citations'],2);
  assert.equal(summarizeSnapshot('otterly',{...ot,domain:'other.com'},periods[0]),null);
});

test('November collection uses read-only dashboard endpoints, selects by evidence date and tolerates failures',async()=>{
  const calls=[];
  const request=async (url,options)=>{
    calls.push([url,options.method]);
    let data;
    if(url.endsWith('/bing')) data={daily:periods.flatMap(daily)};
    if(url.endsWith('/snapshots')) data={snapshots:['2026-12-02','2026-11-02','2026-11-27'].map(end=>({id:end,summary:{end}}))};
    if(url.includes('?id=')) data={snapshot:{payload:{end:'2026-11-27',scope:{device:'mobile'},domain:'medicarefaq.com',rows:[{position:8}]}}};
    return {ok:!!data,json:async()=>data};
  };
  const review=await loadReview('2026-11',{request,now});
  assert.ok(calls.every(([url,method])=>url.startsWith('/api/') && !method));
  assert.equal(calls.filter(([url])=>url.includes('pages=1')).length,1);
  assert.equal(review.snapshots[0].results[0].end,'2026-11-27');
  assert.ok(review.snapshots[1].results[0].issue);
  assert.equal(review.sections.find(s=>s.id==='bing').coverage[0],'Reported');
  assert.equal(review.sections.find(s=>s.id==='traffic').coverage[0],'Unavailable');
});
