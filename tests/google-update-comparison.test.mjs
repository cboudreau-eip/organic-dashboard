import test from 'node:test';
import assert from 'node:assert/strict';
import {updateComparisonWindows} from '../lib/gsc/update-comparison.js';
import {resolvePeriod} from '../lib/gsc/dates.js';
const update={start:'2026-11-10',end:'2026-11-24'};
test('Discover updates do not compare web-search data',()=>assert.equal(updateComparisonWindows({...update,name:'Discover update'},'2026-12-01').phases.length,0));
test('complete rollout produces disjoint equal length windows',()=>{
  const {phases}=updateComparisonWindows(update,'2026-12-20');
  assert.deepEqual(phases.map(p=>[p.start,p.end,p.days,p.early]),[['2026-11-10','2026-11-24',15,false],['2026-11-25','2026-12-09',15,false]]);
  for(const phase of phases){const p=resolvePeriod(phase.selection,'2026-12-20','2026-12-22');assert.equal(p.days,p.priorDays);assert.equal(p.priorEnd,'2026-11-09');}
});
test('partial after period uses matched shorter pre-rollout baseline',()=>{
  const {phases}=updateComparisonWindows(update,'2026-11-30');
  assert.equal(phases[1].days,6);assert.equal(phases[1].early,true);
  assert.equal(phases[1].selection.priorStart,'2026-11-04');
  assert.equal(phases[0].selection.priorStart,'2026-10-26');
});
test('announcement never requests data',()=>assert.equal(updateComparisonWindows({start:null},'2026-11-30').phases.length,0));
test('ongoing rollout is clipped to finalized data and has no after window',()=>{
  const {phases}=updateComparisonWindows({...update,end:null},'2026-11-13');
  assert.equal(phases.length,1);assert.equal(phases[0].end,'2026-11-13');assert.equal(phases[0].early,true);
});
test('completed update with GSC lag does not invent post-rollout data',()=>{
  assert.equal(updateComparisonWindows(update,'2026-11-09').phases.length,0);
  assert.equal(updateComparisonWindows(update,'2026-11-24').phases.length,1);
  assert.equal(updateComparisonWindows(update,'2026-11-20').phases[0].early,true);
});
test('single-day and year boundary rollouts remain valid',()=>{
  const {phases}=updateComparisonWindows({start:'2026-12-31',end:'2026-12-31'},'2027-01-01');
  assert.equal(phases[1].end,'2027-01-01');assert.equal(phases[0].selection.priorStart,'2026-12-30');
});
