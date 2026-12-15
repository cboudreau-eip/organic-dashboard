import test from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {monthlyUpdates} from '../lib/monthly-updates.js';
import {loadReview} from '../lib/monthly-loader.js';
import {prepareDraft} from '../lib/monthly-draft.js';
import {monthlyPresentation} from '../lib/monthly-powerpoint.js';
import {SITE,shiftDate} from '../lib/gsc/report.js';

const month={start:'2026-11-01',end:'2026-11-30'};
const nov={id:'nov',name:'November 2026 core update',start:'2026-11-10',end:'2026-11-24',status:'Completed',url:'https://status.search.google.com/incidents/WLxcJyC6jMWMfryxsKMc'};
const next={name:'December core update',announced:'2026-11-24',status:'Announced',url:'https://status.search.google.com/'};
const latest='2026-12-13';
function get(url) {
  if(url.endsWith('google-updates'))return {updates:[nov,next]};
  const period=Object.fromEntries(new URL(url,'https://example.org').searchParams);
  const after=period.start==='2026-11-25';
  const daily=[];
  for (const [a,b] of [[period.start,period.end],[period.priorStart,period.priorEnd]])
    for(let d=a;d<=b;d=shiftDate(d,1))daily.push({keys:[d]});
  const row=(key,before,during)=>({key,previous:{clicks:before},current:{clicks:after?1:during}});
  return {site:SITE,period,availableThrough:latest,daily,
    previous:{clicks:3059,impressions:521042,ctr:3059/521042,position:15.84},
    current:after?{clicks:509,impressions:215700,ctr:509/215700,position:40.63}:
      {clicks:951,impressions:249657,ctr:951/249657,position:25.47},
    comparisons:{pages:[row(SITE+'faqs/irmaa/',272,44),row('https://example.org/',999,0)],
      queries:[row('irmaa brackets 2026',93,17),{key:'missing',previous:{clicks:500}},row('gain',0,5)]},
    coverage:{limit:2500,queries:{current:2500,previous:2500}}};
}

test('November review loads two comparisons automatically, preserves the draft and exports the evidence',async()=>{
  const calls=[];
  const report=await loadReview('2026-11',{now:new Date('2026-12-15T14:00Z'),request:async url=>{
    if(url.includes('mode=custom')||url.endsWith('google-updates')) {calls.push(url);return Response.json(get(url));}
    if(url.includes('/search?'))return Response.json({availableThrough:latest});
    return Response.json({},{status:503});
  }});
  assert.equal(calls.length,3);
  const [event,announcement]=report.updates.events;
  assert.equal(announcement.phases.length,0);
  assert.deepEqual(event.rows.map(r=>r.slice(1,4)),[
    ['2026-10-26 – 2026-11-09','3,059','—'],
    ['2026-11-10 – 2026-11-24','951','-68.9%'],
    ['2026-11-25 – 2026-12-09','509','-83.4%']]);
  assert.deepEqual(event.phases[1].pages.map(r=>r.delta),[-271]);
  assert.deepEqual(event.phases[0].queries.map(r=>r.delta),[-76,5]);
  assert.match(event.phases[1].note,/Row limit/);
  assert.match(event.actions.flat().join(' '),/irmaa brackets 2026/);
  const generated=await prepareDraft(report);
  const original=await prepareDraft({...report,updates:undefined});
  assert.deepEqual(generated.draft,original.draft);
  const deck=monthlyPresentation(report,{version:1,draft:original.draft},generated);
  const zip=await JSZip.loadAsync(await deck.write({outputType:'nodebuffer'}));
  const xml=(await Promise.all(zip.file(/^ppt\/slides\/.*(xml|rels)$/).map(f=>f.async('string')))).join('');
  for(const phrase of ['November 2026 core update','-83.4%','-271','irmaa brackets 2026','Suggested recovery actions',nov.url,'Announced','Timing alone']) assert.ok(xml.includes(phrase),phrase);
});

test('Short after period uses its own baseline, missing data never implies a complete loss',async()=>{
  const {events:[early]}=await monthlyUpdates(month,'2026-11-27',get);
  assert.equal(early.rows[2][1],'2026-11-07 – 2026-11-09');
  assert.match(early.rows[3][0],/early/);
  for(const corrupt of [r=>r.daily.pop(),r=>r.period.start='2026-01-01',r=>r.site='other',()=>{throw Error()}]){
    const {events:[e]}=await monthlyUpdates(month,latest,url=>{
      const r=get(url);
      if(r.period?.start==='2026-11-25')corrupt(r);
      return r;
    });
    assert.equal(e.rows.length,2);
    assert.equal(e.basis,'During');
    assert.match(e.message,/After comparison unavailable/);
    assert.doesNotMatch(e.message,/All three periods/);
  }
});

test('Unavailable feed, announcements, ongoing and Discover updates are distinct',async()=>{
  assert.match((await monthlyUpdates(month,latest,()=>{throw Error()})).message,/unavailable/);
  const {events}=await monthlyUpdates(month,latest,url=>url.endsWith('google-updates')?
    {updates:[{...nov,name:'Discover update'},next,{...nov,end:null,status:'Rolling out'}]}:get(url));
  assert.deepEqual(events.map(e=>e.phases.length),[0,0,1]);
  assert.match(events[0].message,/Discover/);
  assert.match(events[2].message,/in progress/);
});
