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
async function component(name,imports={}) {
  const filename=resolve('components/dashboard/'+name+'.jsx');
  const {code}=await transform(await readFile(filename,'utf8'),{filename,jsc:{parser:{syntax:'ecmascript',jsx:true},transform:{react:{runtime:'automatic'}}},module:{type:'commonjs'}});
  const mod={exports:{}};
  new Function('require','module','exports',code)(key=>imports[key] || (key.endsWith('.css')?{}:key.startsWith('.')?require(resolve(dirname(filename),key)+'.js'):require(key)),mod,mod.exports);
  return mod;
}
const downloads=[];
const editor=await component('MeetingDraft',{'../../lib/monthly-powerpoint.js':{
  exportPowerPoint:async (report,latest)=>downloads.push([report.month,latest.draft.headline])
}});
const mod=await component('MonthlyReview',{'./MeetingDraft':editor.exports});

test('Monthly review loads only on demand, labels gaps and clears results on month change',async t=>{
  t.mock.timers.enable({apis:['Date'],now:Date.parse('2026-12-14T15:00:00Z')});
  const dom=new JSDOM('<div id="root"></div>',{url:'https://dashboard.example'});
  const old={window:globalThis.window,document:globalThis.document,fetch:globalThis.fetch,IS_REACT_ACT_ENVIRONMENT:globalThis.IS_REACT_ACT_ENVIRONMENT};
  Object.assign(globalThis,{window:dom.window,document:dom.window.document,IS_REACT_ACT_ENVIRONMENT:true});
  const calls=[];
  let saved=null,loseSave=false,changed=false;
  globalThis.fetch=async (url,options)=>{
    if(url.startsWith('/api/analytics/monthly/draft')) {
      if(options.method==='POST'){
        const {month,draft,version}=JSON.parse(options.body);
        assert.equal(month,'2026-11');
        assert.equal(version,saved?.version || 0);
        if(loseSave) return Response.json({},{status:409});
        saved={draft,version:version+1,updated_at:new Date().toISOString()};
      } else assert.equal(url,'/api/analytics/monthly/draft?month=2026-11');
      return Response.json({editable:true,saved});
    }
    calls.push(url);
    if(url.endsWith('/google-updates')) return Response.json({updates:[{id:'nov',name:'November 2026 core update',
      start:'2026-11-10',end:'2026-11-24',status:'Completed',url:'https://status.search.google.com/'}]});
    if(url.includes('mode=custom')) {
      const period=Object.fromEntries(new URL(url,'https://dashboard.example').searchParams);
      const daily=Array.from({length:61},(_,i)=>({keys:[new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10)]}));
      return Response.json({period,daily,site:'https://www.medicarefaq.com/',availableThrough:'2026-11-30',
        current:{clicks:11,impressions:120},previous:{clicks:25,impressions:240},
        comparisons:{pages:[],queries:[{key:'update example',previous:{clicks:3},current:{clicks:1}}]}});
    }
    if(url.includes('/search?') && url.endsWith('compare=previous')) {
      const daily=Array.from({length:61},(_,i)=>({keys:[new Date(Date.UTC(2026,9,1+i)).toISOString().slice(0,10)]}));
      return Response.json({daily,availableThrough:'2026-11-30',
        period:{start:'2026-11-01',end:'2026-11-30',priorStart:'2026-10-01',priorEnd:'2026-10-31'},
        current:{clicks:changed?3020:3016,impressions:625494,position:22.7,ctr:0.0048},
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
    const updates=document.querySelector('[aria-label="Google algorithm updates"]');
    assert.match(updates.textContent,/November 2026 core update/);
    assert.match(updates.textContent,/Matched before/);
    assert.match(updates.textContent,/After \(early\)/);
    const after=updates.querySelectorAll('details')[1];
    await act(async()=>after.querySelector('summary').click());
    assert.ok(after.open);
    assert.match(after.textContent,/update example/);
    assert.match(updates.textContent,/Check search intent/);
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

    const byLabel=label=>document.querySelector('[aria-label="'+label+'"]');
    const panel=()=>byLabel('Meeting draft');
    const waitForDraft=async()=>{
      for(let i=0;i<100 && !panel();i++) await act(async()=>new Promise(r=>setTimeout(r,10)));
      assert.ok(panel(),document.body.textContent.slice(0,450));
    };
    const click=async name=>{
      const button=[...document.querySelectorAll('button')].find(el=>el.textContent===name);
      assert.ok(button,name);assert.equal(button.disabled,false);
      await act(async()=>button.click());
    };
    const enter=async (input,value)=>{
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(input),'value').set.call(input,value);
      await act(async()=>input.dispatchEvent(new window.Event(input.tagName==='SELECT'?'change':'input',{bubbles:true})));
    };
    await waitForDraft();
    await click('Edit meeting draft');
    const [headline,findings]=panel().querySelectorAll('textarea');
    assert.match(headline.value,/Google clicks fell/);
    await enter(headline,'November meeting priorities');
    await enter(findings,'Google traffic fell.\nReview the coverage gaps.');
    assert.ok(input.disabled);
    assert.ok(document.querySelector('button[type=submit]').disabled);
    const top=()=>panel().querySelector('[aria-label="Meeting priorities"] article');
    const excluded=top().querySelector('button span:nth-child(2)').textContent;
    await enter(top().querySelector('select'),'excluded');
    await act(async()=>top().querySelector('button').click());
    await enter(top().querySelector('textarea'),'Reconcile missing November days with Ben.');
    await enter(top().querySelector('input[type=date]'),'2026-12-18');
    await act(async()=>top().querySelector('[aria-label^="Move down"]').click());
    await click('Preview draft');
    assert.doesNotMatch(byLabel('Meeting preview').textContent,/Leave out/);
    assert.ok(!byLabel('Meeting preview').textContent.includes(excluded));
    assert.match(byLabel('Meeting preview').textContent,/Reconcile missing November days/);
    assert.match(document.body.textContent,/Partial · 8 of 30 days/);
    const download=()=>[...panel().querySelectorAll('button')].find(b=>b.textContent==='Download PowerPoint');
    assert.equal(download(),undefined);
    assert.equal(saved,null);
    await click('Save draft');
    assert.equal(input.disabled,false);
    await click('Download PowerPoint');
    assert.deepEqual(downloads,[['2026-11','November meeting priorities']]);
    saved.version++;
    await click('Download PowerPoint');
    assert.match(panel().textContent,/saved draft changed/);
    assert.equal(downloads.length,1);
    saved.version--;
    assert.equal(saved.draft.items.filter(i=>i.group==='priority')[1].due,'2026-12-18');
    await click('Run again');
    await waitForDraft();
    assert.doesNotMatch(panel().textContent,/Source results have changed/);
    await click('Preview');
    assert.match(byLabel('Meeting preview').textContent,/November meeting priorities/);
    assert.ok(!byLabel('Meeting preview').textContent.includes(excluded));
    assert.match(document.body.textContent,/Google clicks fell by 3,056/);
    changed=true;
    await click('Run again');
    await waitForDraft();
    assert.match(panel().textContent,/Source results have changed/);
    assert.equal(download().disabled,true);
    await click('Edit meeting draft');
    assert.equal(panel().querySelector('textarea').value,'November meeting priorities');
    await click('+ Add priority');
    await enter(panel().querySelector('article input'),'Review team capacity');
    loseSave=true;
    await click('Save draft');
    assert.match(panel().textContent,/newer draft/);
    assert.equal(panel().querySelector('article input').value,'Review team capacity');
    window.confirm=()=>false;
    await click('Load saved version');
    assert.equal(input.disabled,true);
    window.confirm=()=>true;
    await click('Load saved version');
    await waitForDraft();
    assert.equal(input.disabled,false);
    assert.equal(saved.version,1);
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
