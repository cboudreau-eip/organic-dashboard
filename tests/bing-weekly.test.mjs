import test from 'node:test';
import assert from 'node:assert/strict';
import {weeklyComparison,weeklyBaseline,filterWeeklyRows} from '../lib/bing/weekly.js';
const row=(date,key,clicks,impressions=100,position=5)=>({date,key,clicks,impressions,ctr:impressions?clicks/impressions:null,position});
const current='2026-11-27',prior='2026-11-20';
test('weekly baselines use exact seven-day and 52-week offsets',()=>{
 assert.equal(weeklyBaseline(current,'previous'),prior);
 assert.equal(weeklyBaseline(current,'year'),'2025-11-28');
});
test('matched rows calculate click gains, losses, CTR points and position improvements',()=>{
 const result=weeklyComparison([row(prior,'gain',10,100,6),row(current,'gain',20,200,3),row(prior,'loss',10),row(current,'loss',5)],current,prior);
 const gain=result.rows.find(r=>r.key==='gain'),loss=result.rows.find(r=>r.key==='loss');
 assert.equal(result.available,true);assert.equal(gain.clicks,10);assert.equal(gain.percent,100);assert.equal(gain.impressions,100);assert.equal(gain.ctr,0);assert.equal(gain.position,3);assert.equal(gain.status,'gaining');
 assert.equal(loss.clicks,-5);assert.equal(loss.percent,-50);assert.equal(loss.status,'losing');
});
test('union retains rows present in only one report without claiming zero or growth',()=>{
 const result=weeklyComparison([row(current,'current-only',9),row(prior,'prior-only',12)],current,prior);
 assert.equal(result.rows.length,2);assert.deepEqual(result.rows.map(r=>r.status),['current-only','prior-only']);
 for(const r of result.rows){assert.equal(r.clicks,null);assert.equal(r.percent,null);assert.equal(r.impressions,null);assert.equal(r.position,null);}
});
test('missing report is unavailable rather than a substitute week or a zero baseline',()=>{
 const result=weeklyComparison([row(current,'query',10),row('2026-11-13','query',5)],current,prior);
 assert.equal(result.available,false);assert.equal(result.priorCount,0);assert.equal(result.rows[0].status,'unavailable');assert.equal(result.rows[0].clicks,null);
});
test('confirmed zero supports absolute changes but not a percentage baseline',()=>{
 const result=weeklyComparison([row(prior,'query',0,0,null),row(current,'query',2)],current,prior).rows[0];
 assert.equal(result.clicks,2);assert.equal(result.percent,null);assert.equal(result.ctr,null);assert.equal(result.position,null);assert.equal(result.status,'gaining');
});
test('exact page identities remain separate; filters and sorting keep uncomparable rows last',()=>{
 const rows=weeklyComparison([row(current,'https://a/page',10),row(prior,'https://a/page/',5),row(current,'gain',15),row(prior,'gain',5),row(current,'loss',2),row(prior,'loss',5)],current,prior).rows;
 assert.equal(rows.length,4);assert.equal(filterWeeklyRows(rows,{sort:'gains'})[0].key,'gain');assert.equal(filterWeeklyRows(rows,{sort:'losses'})[0].key,'loss');
 assert.equal(filterWeeklyRows(rows,{status:'gaining'}).length,1);assert.equal(filterWeeklyRows(rows,{search:'  HTTPS://A/ '}).length,2);
 assert.equal(filterWeeklyRows(rows,{status:'unchanged'}).length,0);
});
