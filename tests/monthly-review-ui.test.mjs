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
    if(url.includes('/search?') && url.endsWith('compare=previous')) {
      const daily=Array.from({length:61},(_,i)=>({keys:[new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10)]}));
      return Response.json({daily,availableThrough:'2026-11-30',
        period:{start:'2026-11-01',end:'2026-11-30',priorStart:'2026-10-01',priorEnd:'2026-10-31'},
        current:{clicks:3016,impressions:625494,position:22.7,ctr:0.0048},
        previous:{clicks:6072,impressions:1123032,position:14.3,ctr:0.0054},
        comparisons:{pages:[{key:'https://www.medicarefaq.com/faqs/irmaa/',current:{clicks:227},previous:{clicks:491}}],
          queries:[{key:'best medicare supplement plans',current:{position:12,impressions:85}}]}});
    }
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
    assert.match(document.body.textContent,/Google clicks fell by 3,056/);
    const briefing=document.querySelector('[aria-label="Monthly briefing"]');
    const expand=async pattern=>{
      const summary=[...briefing.querySelectorAll('summary')].find(el=>pattern.test(el.textContent));
      assert.ok(summary);
      await act(async()=>summary.click());
      assert.equal(summary.parentElement.open,true);
      return summary.parentElement;
    };
    const before=calls.length;
    assert.match((await expand(/What changed in search/)).textContent,/2,690 fewer clicks/);
    const page=await expand(/Review .*irmaa/);
    assert.equal(page.querySelector('a').href,'https://www.medicarefaq.com/faqs/irmaa/');
    assert.match(page.textContent,/Proposed lead/);
    assert.match((await expand(/Other recommendations/)).textContent,/best medicare supplement plans/);
    assert.equal(calls.length,before);
    await act(async()=>{
      Object.getOwnPropertyDescriptor(window.HTMLInputElement.prototype,'value').set.call(input,'2026-10');
      input.dispatchEvent(new window.Event('input',{bubbles:true}));
    });
    assert.doesNotMatch(document.body.textContent,/Coverage for Nov 2026|Google clicks fell|Meeting priorities/);
    assert.equal(document.querySelector('button').textContent,'Run review');
  } finally {
    await act(async()=>root.unmount());
    dom.window.close();
    Object.assign(globalThis,old);
  }
});
