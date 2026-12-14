import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {resolve,dirname} from 'node:path';
import React,{act} from 'react';
import {JSDOM} from 'jsdom';
import {transform,loadBindings} from 'next/dist/build/swc/index.js';

const require=createRequire(import.meta.url);
await loadBindings();
const filename=resolve('components/dashboard/MonthlyReview.jsx');
const {code}=await transform(await readFile(filename,'utf8'),{filename,jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
const mod={exports:{}};
new Function('require','module','exports',code)(name=>name.endsWith('.css')?{}:name.startsWith('.')?require(resolve(dirname(filename),name)+'.js'):require(name),mod,mod.exports);

test('Monthly review loads only on demand, labels gaps and clears results on month change',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-14T15:00:00Z')});
  const dom=new JSDOM('<div id="root"></div>',{url:'https://dashboard.example'});
  const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const calls=[];
  globalThis.fetch=async url=>{
    calls.push(url);
    if(url.endsWith('/periods')) return Response.json({leadDataThrough:'2026-11-08',months:[
      {month:'2026-11',metrics:[{key:'eipLeads',reportedDays:8,total:146,missingDays:22}]}
    ]});
    return Response.json({},{status:503});
  };
  const {createRoot}=await import('react-dom/client');
  const root=createRoot(document.getElementById('root'));
  try {
    await act(async()=>root.render(React.createElement(mod.exports.default)));
    const input=document.querySelector('input');
    assert.equal(input.value,'2026-11');
    assert.equal(calls.length,0);
    await act(async()=>document.querySelector('button').click());
    assert.ok(calls.length>0);
    assert.match(document.body.textContent,/Partial · 8 of 30 days/);
    assert.match(document.body.textContent,/No Nov 2025 baseline/);
    assert.match(document.body.textContent,/Oct 2026/);
    await act(async()=>{
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'2026-10');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.doesNotMatch(document.body.textContent,/Coverage for Nov 2026/);
    assert.equal(document.querySelector('button').textContent,'Run review');
  } finally {
    await act(async()=>root.unmount());
    dom.window.close();
    Object.assign(globalThis,old);
  }
});
