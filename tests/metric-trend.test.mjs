import test from 'node:test';
import assert from 'node:assert/strict';
import {metricTrend} from '../lib/metric-trend.js';
test('trend fits rising, falling and flat observed series',()=>{
 assert.deepEqual(metricTrend([2,4,6]),{first:0,last:2,start:2,end:6,slope:2});
 assert.equal(metricTrend([8,5,2]).slope,-3);
 assert.equal(metricTrend([0,0,0]).slope,0);
});
test('missing intervals retain their positions and are not zero-filled',()=>{
 const fit=metricTrend([2,null,6,8]); assert.equal(fit.first,0);assert.equal(fit.last,3);assert.ok(Math.abs(fit.start-2)<1e-10);assert.equal(fit.end,8);assert.equal(fit.slope,2);
 assert.equal(metricTrend([null,2,NaN,4]),null);
 assert.equal(metricTrend([]),null);
});
