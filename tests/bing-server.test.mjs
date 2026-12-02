import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
const hooks=registerHooks({resolve(specifier,context,next){return specifier==='server-only'?{url:'data:text/javascript,export{}',shortCircuit:true}:next(specifier,context);}});
test('Bing reads only the verified MedicareFAQ property and caches complete reports',async()=>{
 const original=globalThis.fetch,old=process.env.BING_WEBMASTER_API_KEY;
 process.env.BING_WEBMASTER_API_KEY='test-private-key';let calls=0;
 globalThis.fetch=async input=>{
  calls++;const url=new URL(input),method=url.pathname.split('/').at(-1);
  assert.equal(url.searchParams.get('apikey'),'test-private-key');
  if(method==='GetUserSites')return Response.json({d:[{Url:'https://medicarefaq.com/',IsVerified:true}]});
  assert.equal(url.searchParams.get('siteUrl'),'https://medicarefaq.com/');
  return Response.json({d:[{Date:'/Date(1795996800000)/',Clicks:2,Impressions:10,Query:'plan g',AvgImpressionPosition:3}]});
 };
 try{const {bingPerformance}=await import('../lib/bing/server.js?test=complete');const a=await bingPerformance();const b=await bingPerformance();assert.equal(calls,4);assert.deepEqual(a,b);assert.ok(!JSON.stringify(a).includes('test-private-key'));assert.equal(a.daily[0].clicks,2);}
 finally{globalThis.fetch=original;if(old===undefined)delete process.env.BING_WEBMASTER_API_KEY;else process.env.BING_WEBMASTER_API_KEY=old;}
});
test('unverified access is rejected before any reporting calls',async()=>{
 const original=globalThis.fetch,old=process.env.BING_WEBMASTER_API_KEY;process.env.BING_WEBMASTER_API_KEY='test';let calls=0;
 globalThis.fetch=async()=>{calls++;return Response.json({d:[{Url:'https://medicarefaq.com/',IsVerified:false}]});};
 try{const {bingPerformance}=await import('../lib/bing/server.js?test=unverified');await assert.rejects(bingPerformance(),/not verified/);assert.equal(calls,1);}
 finally{globalThis.fetch=original;if(old===undefined)delete process.env.BING_WEBMASTER_API_KEY;else process.env.BING_WEBMASTER_API_KEY=old;}
});
test('weekly failures remain unavailable and retryable while daily totals survive',async()=>{
 const original=globalThis.fetch,old=process.env.BING_WEBMASTER_API_KEY;process.env.BING_WEBMASTER_API_KEY='test';let calls=0;
 globalThis.fetch=async input=>{calls++;const method=new URL(input).pathname.split('/').at(-1);
 if(method==='GetUserSites')return Response.json({d:[{Url:'https://medicarefaq.com/',IsVerified:true}]});
 if(method==='GetRankAndTrafficStats')return Response.json({d:[{Date:'/Date(1795996800000)/',Clicks:2,Impressions:10}]});
 return new Response('',{status:503});};
 try{const {bingPerformance}=await import('../lib/bing/server.js?test=partial');const a=await bingPerformance();assert.equal(a.daily[0].clicks,2);assert.ok(a.queries.error);await bingPerformance();assert.equal(calls,8);}
 finally{globalThis.fetch=original;if(old===undefined)delete process.env.BING_WEBMASTER_API_KEY;else process.env.BING_WEBMASTER_API_KEY=old;}
});
test.after(()=>hooks.deregister());
