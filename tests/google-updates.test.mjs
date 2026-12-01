import test from 'node:test';
import assert from 'node:assert/strict';
import {normalizeGoogleUpdates,relevantUpdates,updateMarkers} from '../lib/google-updates.js';
const incident=(extra={})=>({id:'core',service_name:'Ranking',external_desc:'November core update',begin:'2026-11-10T18:06:00Z',updates:[{when:'2026-11-10T18:06:00Z',text:'Released the November core update.'}],...extra});
test('preannouncement is not a rollout even when feed begin is populated',()=>{
  const [u]=normalizeGoogleUpdates([incident({updates:[{when:'2026-11-24T15:02:00Z',text:'Preannounced the December core update. Scheduled to be released in December.'}],end:null})]);
  assert.equal(u.status,'Announced'); assert.equal(u.start,null); assert.equal(u.announced,'2026-11-24');
  assert.equal(relevantUpdates([u],'2026-11-25','2026-12-01').length,0);
});
test('announcement transitions to rolling out using actual release date',()=>{
  const [u]=normalizeGoogleUpdates([incident({updates:[{when:'2026-11-01T18:00:00Z',text:'Preannounced update.'},...incident().updates]})]);
  assert.equal(u.status,'Rolling out'); assert.equal(u.start,'2026-11-10');
});
test('completed status uses official end and Pacific calendar date',()=>{
  const [u]=normalizeGoogleUpdates([incident({end:'2026-11-25T01:00:00Z'})]);
  assert.equal(u.status,'Completed'); assert.equal(u.end,'2026-11-24');
  assert.equal(relevantUpdates([u],'2026-11-24','2026-11-30').length,1);
  assert.equal(relevantUpdates([u],'2026-11-25','2026-11-30').length,0);
});
test('markers clip rollout to loaded selected dates and mark completion only when visible',()=>{
  const [u]=normalizeGoogleUpdates([incident({end:'2026-11-12T18:00:00Z'})]);
  assert.deepEqual(updateMarkers([u],['2026-11-11','2026-11-12',null]).map(({first,last,completion})=>({first,last,completion})),[{first:0,last:1,completion:1}]);
  assert.equal(updateMarkers([u],['2026-11-11'])[0].completion,-1);
});
test('unrelated crawling incidents are excluded and invalid feed fails',()=>{
  assert.equal(normalizeGoogleUpdates([incident({service_name:'Crawling'}),incident({external_desc:'Ranking outage'})]).length,0);
  assert.throws(()=>normalizeGoogleUpdates({}));
});
test('ongoing rollout overlaps a range after its start; announcement is only a point',()=>{
  const [u]=normalizeGoogleUpdates([incident()]);
  assert.equal(relevantUpdates([u],'2026-11-20','2026-11-25').length,1);
  assert.equal(updateMarkers([],[]).length,0);
});
