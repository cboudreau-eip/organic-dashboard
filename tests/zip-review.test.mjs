import test from 'node:test';
import assert from 'node:assert/strict';
import {joinEvidence,windowDates,zipQuery,opportunities,categories} from '../lib/growth-hunter/zip.js';

test('uses completed Eastern days and counts sessions with ZIP submissions after entry',()=>{
 const period=windowDates(new Date('2026-12-19T01:00Z'));
 assert.deepEqual(period,{start:'2026-09-19',recent:'2026-11-20',end:'2026-12-17'});
 const {query}=zipQuery(period);
 for(const term of ['Organic Search','step_1_zip','first_zip >= first_view','2026-12-18 00:00:00'])assert.ok(query.includes(term));
});
test('invalid, truncated and empty ZIP comparisons fail closed',()=>{
 for(const results of [[],[['/',100,3,4,5]],[['/',100,3,50,0]],Array(5001).fill(['/',100,10,30,2])])
  assert.throws(()=>joinEvidence({results}));
});
test('joins by MedicareFAQ page and ranks distinct pages with qualified categories',()=>{
 const results=[['/plan-g',200,50,60,1],['/plan-g/',50,10,10,1],['/compare',35,3,10,2],['/plan-f',300,12,160,8],
 ...Array.from({length:35},(_,i)=>['/plan-n/'+i,150,20,45,8])];
 const rows=results.map(([p])=>({keys:['compare plans','https://www.medicarefaq.com'+p],impressions:60,position:16,clicks:0}));
 rows.push({keys:['wrong domain','https://other.example/plan-g'],impressions:500});
 const a=opportunities(joinEvidence({results},{rows},[{key:'/plan-g',clicks:5,impressions:100}],[{scope:{engine:'Google',device:'mobile'},end:'2026-12-10',rows:[{landing:'/plan-g',keyword:'cost',position:12}]}]));
 const g=a.items.find(x=>x.p==='/plan-g/');
 assert.equal(g.z,60);assert.equal(g.bing.clicks,5);assert.equal(g.keywords[0].rank,12);assert.equal(g.queries.length,2);
 for(const list of Object.values(a.lists)){
  assert.equal(new Set(list.map(x=>x.p)).size,25);
  assert.deepEqual(new Set(list.map(r=>a.items.find(x=>x.p===r.p).category)),new Set(categories));
  assert.ok(list.every((r,i)=>r.score<=100&&r.score>0&&(!i||r.score<=list[i-1].score)));
 }
});
test('missing search sources do not fabricate keyword evidence or pad the list',()=>{
 const a=opportunities(joinEvidence({results:[['/plan-g',200,50,60,1]]}));
 assert.equal(a.lists.Balanced.length,1);assert.equal(a.items[0].category,'Protect');
 assert.equal(a.items[0].values[4],0);
});
