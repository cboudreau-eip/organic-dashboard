import test from 'node:test';
import assert from 'node:assert/strict';
import {gscJson} from '../lib/gsc/request.js';

test('successful reports retain the requested payload and fresh timeout signal',async()=>{
  const body={rows:[{clicks:170}]};
  const result=await gscJson('https://example.test',{method:'POST',body:'query'},{fetchImpl:async(url,options)=>{
    assert.equal(options.body,'query'); assert.equal(options.signal.aborted,false);
    return Response.json(body);
  }});
  assert.deepEqual(result,body);
});
test('a transient timeout retries with a new signal and returns real data',async()=>{
  let calls=0,signal;
  const result=await gscJson('https://example.test',{}, {fetchImpl:async(url,options)=>{
    if(calls++===0){signal=options.signal;throw new DOMException('Timeout','TimeoutError');}
    assert.notEqual(options.signal,signal);
    return Response.json({rows:[{clicks:170}]});
  }});
  assert.equal(calls,2); assert.equal(result.rows[0].clicks,170);
});
test('rate limits and server failures retry, but invalid queries and access failures do not',async()=>{
  for(const status of [429,503,400,401,403]){
    let calls=0;
    const promise=gscJson('https://example.test',{}, {fetchImpl:async()=>{calls++;return new Response('',{status});}});
    await assert.rejects(promise,e=>e.status===status);
    assert.equal(calls,[429,503].includes(status)?2:1);
  }
});
test('persistent timeout remains an error, never empty or zero results',async()=>{
  let calls=0;
  await assert.rejects(gscJson('https://example.test',{}, {fetchImpl:async()=>{calls++;throw new DOMException('Timeout','TimeoutError');}}),{name:'TimeoutError'});
  assert.equal(calls,2);
});
