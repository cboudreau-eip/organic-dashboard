import test from 'node:test';
import assert from 'node:assert/strict';
import { analyzeMonth, candidateFor } from '../lib/monthly-analysis.js';
import { measureSource, reviewPeriods, sources } from '../lib/monthly-review.js';
import { shiftDate } from '../lib/gsc/report.js';

const periods=reviewPeriods('2026-11',new Date('2026-12-14T12:00:00Z'));
const [nov,oct]=periods;
const dates=p=>Array.from({length:p.days},(_,i)=>shiftDate(p.start,i));
const matched=(key,prior,current)=>({key,previous:prior===null?null:{clicks:prior},current:{clicks:current}});
function search(){
  return {
    period:{...nov,priorStart:oct.start,priorEnd:oct.end},availableThrough:nov.end,
    daily:[...dates(nov),...dates(oct)].map(d=>({keys:[d]})),
    current:{clicks:3016,impressions:625494,ctr:3016/625494,position:22.7},
    previous:{clicks:6072,impressions:1123032,ctr:6072/1123032,position:14.3},
    comparisons:{pages:[matched('https://other.example/',2000,1),matched('javascript:alert(1)',2000,1),
      matched('/faqs/irmaa/',491,227),matched('/blog/new/',null,900),matched('/blog/winner/',12,41)],
      queries:['how to apply for medicare food allowance','best medicare supplement plan g'].map((key,i)=>({
        key,current:{impressions:i?80:10000,position:11.5}
      }))}
  };
}
const prompts=[
  {prompt:'Compare plans?',mentions:0,domainMentions:0,competitors:[{mentions:20}]},
  {prompt:'What are the IRMAA brackets?',mentions:0,domainMentions:0,competitors:[{mentions:11}]},
  {prompt:'Already cited',mentions:0,domainMentions:1,competitors:[{mentions:99}]}
];
function fixture(google=search()) {
  const data={
    google:[google,null],
    traffic:periods.map((p,i)=>({...p,traffic:{views:i===2?0:10,visitors:2},engagement:{sessions:i?46354:40084},
      trend:dates(p).map(date=>({date,views:i===2?0:10}))})),
    conversion:periods.map((p,i)=>({...p,conversion:{
      totals:{sessions:40000,quoteStarts:i?1799:1851,contactSessions:i?487:7,completedFunnel:i?467:7,rate:0.02},
      daily:dates(p).map((date,j)=>({date,sessions:100,contactSessions:i||j===0?1:0}))
    }})),
    bing:{daily:periods.flatMap(p=>dates(p).map(date=>({date,clicks:1,impressions:10})))},
    leads:{leadDataThrough:'2026-11-08',months:periods.map(p=>({...p,metrics:sources.leads.metrics.map(([key])=>({
      key,total:146,missingDays:p.days-8,reportedDays:8
    }))}))}
  };
  return {periods,sections:Object.keys(sources).map(id=>measureSource(id,data[id],periods)),pages:[],
    snapshots:[{results:[{issue:'No snapshot'}]},{results:[{...nov,candidate:candidateFor('otterly',{prompts})}]}]};
}

test('November priorities separate tracking, incomplete business data and observed search losses',()=>{
  const google=search(),report=fixture(google);
  const before=structuredClone(report);
  const a=analyzeMonth(report,google);
  assert.deepEqual(report,before);
  assert.deepEqual(a.actions.slice(0,3).map(x=>x.id),['tracking','leads','page']);
  assert.ok(a.actions.every(x=>x.decision && x.owner && x.measure && x.evidence && x.action));
  assert.match(a.summary,/3,056/);
  assert.equal(a.drivers[0].exposure,-2690);
  assert.equal(a.drivers[0].ctr,-366);
  assert.equal(a.drivers[0].net,a.drivers[0].exposure+a.drivers[0].ctr);
  assert.deepEqual(a.pages.losses.map(p=>p.delta),[-264]);
  assert.deepEqual(a.pages.gains.map(p=>p.delta),[29]);
  assert.equal(a.pages.term.key,'best medicare supplement plan g');
  assert.match(a.actions.find(x=>x.id==='citation').evidence,/IRMAA/);
  assert.equal(a.actions.find(x=>x.id==='citation').href,'https://www.medicarefaq.com/faqs/irmaa/');
  assert.ok(!a.actions.some(x=>['completion','opportunities'].includes(x.id)));
  assert.ok(!a.movements.some(t=>/EIP leads|Nov 2025.*sessions/.test(t)));
  assert.match(a.movements[0],/down 13.5%/);
});

test('wrong dates, incomplete daily input and zero baselines suppress unsupported page comparisons',()=>{
  for (const change of [r=>{r.period.priorStart='2026-10-02';},r=>r.daily.pop(),r=>{r.previous.clicks=0;}]){
    const google=search();
    change(google);
    const result=analyzeMonth(fixture(google),google);
    assert.ok(!result.drivers.some(d=>d.source==='Google'));
    assert.deepEqual(result.pages.losses,[]);
    assert.ok(!result.actions.some(a=>a.id==='page'));
  }
});

test('Semrush requires explicit buying intent, demand, known low difficulty and an unreported rank',()=>{
  const row={keyword:'medicare plan f vs plan g',volume:1600,difficulty:10,intents:'c',position:null};
  const rows=[{...row,volume:3000,intents:'i'},{...row,volume:3000,difficulty:31},{...row,difficulty:null},
    {...row,volume:3000,position:3},{...row,volume:null},{...row,keyword:'customer service'}];
  assert.equal(candidateFor('semrush',{rows}),null);
  assert.equal(candidateFor('semrush',{rows:[...rows,row]}).keyword,row.keyword);
  assert.deepEqual(candidateFor('otterly',{prompts}).map(p=>p.competitors),[20,11]);
});

test('a verified completion decline can propose a page investigation only on the eligible cohort',()=>{
  const google=search(),report=fixture(google);
  report.sections=report.sections.map(s=>s.id!=='conversion'?s:measureSource('conversion',periods.map((p,i)=>({
    ...p,conversion:{totals:{sessions:200,contactSessions:80,quoteStarts:100,completedFunnel:i?60:40,rate:40},
      daily:dates(p).map(date=>({date,sessions:5,contactSessions:1}))}
  })),periods));
  report.pages=[{page:'/example/',quoteStarts:45,completedFunnel:3},{page:'//other.example',quoteStarts:90,completedFunnel:0}];
  const a=analyzeMonth(report,google);
  assert.equal(a.actions.find(x=>x.id==='completion').href,'https://www.medicarefaq.com/example/');
  assert.ok(!a.actions.some(x=>x.id==='tracking'));
});

test('failed sources produce a recovery decision without invented performance or page recommendations',()=>{
  const report=fixture();
  report.sections=Object.keys(sources).map(id=>measureSource(id,null,periods));
  report.snapshots=[{results:[{}]},{results:[{}]}];
  const a=analyzeMonth(report,null);
  assert.equal(a.summary,null);
  assert.deepEqual(a.movements,[]);
  assert.deepEqual(a.actions.map(x=>x.id),['availability']);
});
