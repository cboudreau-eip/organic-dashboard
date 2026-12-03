import test from 'node:test';
import assert from 'node:assert/strict';
import {bingDate,normalizeBingRows,bingPeriod,bingComparison} from '../lib/bing/report.js';
const row=(date,clicks=10,impressions=100)=>({Date:`/Date(${Date.parse(date+'T00:00:00Z')})/`,Clicks:clicks,Impressions:impressions});
test('Bing dates respect explicit source offsets and reject malformed dates',()=>{
 assert.equal(bingDate('/Date(1316156400000-0700)/'),'2011-09-16');
 assert.equal(bingDate(row('2026-11-30').Date),'2026-11-30');
 assert.throws(()=>bingDate('not-a-date'));
});
test('daily totals calculate weighted CTR and flag missing days without filling zeros',()=>{
 const r=bingPeriod(normalizeBingRows([row('2026-11-24',1,10),row('2026-11-30',9,90)]),7);
 assert.equal(r.start,'2026-11-24');assert.equal(r.clicks,10);assert.equal(r.ctr,.1);assert.equal(r.missing,5);assert.equal(r.daily.length,2);
 assert.equal(bingPeriod([],28),null);
});
test('weekly dates and unavailable positions stay separate from daily totals',()=>{
 const r=normalizeBingRows([{...row('2026-11-27',0,0),Query:'plan g',AvgImpressionPosition:-1}],true);
 assert.equal(r[0].date,'2026-11-27');assert.equal(r[0].position,null);assert.equal(r[0].ctr,null);
});
test('duplicate rows and invalid metrics fail instead of inflating totals',()=>{
 assert.throws(()=>normalizeBingRows([row('2026-11-30'),row('2026-11-30')]));
 assert.throws(()=>normalizeBingRows([row('2026-11-30',-1)]));
 assert.throws(()=>normalizeBingRows([row('2026-11-30')],true));
});
const series=(start,n,clicks=10,impressions=100)=>Array.from({length:n},(_,i)=>row(new Date(Date.parse(start)+i*86400000).toISOString().slice(0,10),clicks,impressions));
test('previous comparison uses latest available day, equal periods and weighted CTR changes',()=>{
 const r=bingComparison(normalizeBingRows([...series('2026-11-17',7),...series('2026-11-24',7,20,100)]),7);
 assert.equal(r.current.end,'2026-11-30');assert.equal(r.previous.start,'2026-11-17');assert.equal(r.previous.end,'2026-11-23');assert.equal(r.complete,true);
 assert.equal(r.changes.clicks,100);assert.equal(r.changes.impressions,0);assert.equal(r.changes.ctr,10);assert.equal(r.points.length,7);
});
test('missing days withhold changes and stay gaps; unavailable history is not zero',()=>{
 const r=bingComparison(normalizeBingRows(series('2026-11-24',7)),7);
 assert.equal(r.previous.clicks,null);assert.equal(r.complete,false);assert.equal(r.changes.clicks,null);assert.equal(r.points[0].previous,null);
 const partial=bingComparison(normalizeBingRows([...series('2026-11-17',6),...series('2026-11-24',7)]),7);
 assert.equal(partial.previous.missing,1);assert.equal(partial.changes.ctr,null);assert.equal(partial.points[6].previous,null);
});
test('zero baselines avoid infinity and zero-impression CTR stays unavailable',()=>{
 const r=bingComparison(normalizeBingRows([...series('2026-11-17',7,0,0),...series('2026-11-24',7)]),7);
 assert.equal(r.complete,true);assert.equal(r.previous.clicks,0);assert.equal(r.changes.clicks,null);assert.equal(r.changes.ctr,null);
});
test('same dates last year clamps leap day and identifies unequal lengths',()=>{
 const r=bingComparison(normalizeBingRows([...series('2023-02-23',6),...series('2024-02-23',7)]),7,'year');
 assert.equal(r.previous.end,'2023-02-28');assert.equal(r.previous.expected,6);assert.equal(r.current.expected,7);assert.equal(r.points[6].previousDate,null);
 assert.equal(bingComparison([],7),null);assert.equal(bingComparison(normalizeBingRows(series('2026-11-24',7)),'all'),null);
 assert.equal(bingComparison(normalizeBingRows(series('2026-11-24',7)),7,'none'),null);
});
