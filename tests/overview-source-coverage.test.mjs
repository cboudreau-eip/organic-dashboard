import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import React,{act} from 'react';
import {createRoot} from 'react-dom/client';
import {JSDOM} from 'jsdom';
import {transform,loadBindings} from 'next/dist/build/swc/index.js';
const require=createRequire(import.meta.url);
await loadBindings();
const filename=resolve('components/dashboard/OverviewThird.jsx');
const {code}=await transform(await readFile(filename,'utf8'),{filename,jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const mod={exports:{}};
new Function('require','module','exports',code)(name=>name.endsWith('.css')?{}:name==='./OrganicOverview'?()=>null:name.startsWith('.')?require(resolve(dirname(filename),name)+'.js'):require(name),mod,mod.exports);
test('Overview shows import coverage after a rejected range without substituting different-period leads',async()=>{
 const dom=new JSDOM('<div id="root"></div>',{url:'https://dashboard.example'});
 const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
 const calls=[];
 globalThis.fetch=async url=>{calls.push(url);return url.includes('/search?')?Response.json({period:{start:'2026-11-10',end:'2026-12-07',priorStart:'2026-10-13',priorEnd:'2026-11-09'},availableThrough:'2026-12-07',daily:[],current:{clicks:10,impressions:100,position:4},previous:{clicks:20,impressions:200,position:3},comparisons:{queries:[],pages:[]}}):url.includes('?')?Response.json({error:'Range outside import'},{status:400}):Response.json({leadDataThrough:'2026-11-08',metrics:[{key:'eipLeads',total:999,previous:{total:998}}]});};
 const root=createRoot(document.getElementById('root'));
 try{
  await act(async()=>{root.render(React.createElement(mod.exports.default));await new Promise(r=>setTimeout(r,30));});
  assert.match(document.querySelector('.reporting-dates').textContent,/Imported leads through 2026-11-08/);
  const leads=[...document.querySelectorAll('article')].find(n=>n.textContent.includes('Organic Leads'));
  assert.match(leads.textContent,/Incomplete or unavailable import/);
  assert.ok(!leads.textContent.includes('999'));
  assert.ok(calls.includes('/api/analytics/datorama/periods'));
 }finally{await act(async()=>root.unmount());Object.assign(globalThis,old);dom.window.close();}
});
