import test from 'node:test';
import assert from 'node:assert/strict';
import {bingDate,normalizeBingRows,bingPeriod} from '../lib/bing/report.js';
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
