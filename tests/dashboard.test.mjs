import { test } from 'node:test';
import assert from 'node:assert/strict';
import { JSDOM, VirtualConsole } from 'jsdom';
import { dashboardMarkup } from '../components/dashboard/markup.js';
import { initializeDashboard } from '../components/dashboard/runtime.js';

test('Datorama card offers the owner an import action and hides it from other users',()=>{
 const dom=new JSDOM('<div id="host"></div>',{url:'http://localhost/dashboard'}),names=['window','document','localStorage','AbortController','scrollTo','fetch'],previous=names.map(n=>Object.getOwnPropertyDescriptor(globalThis,n));
 Object.assign(globalThis,{window:dom.window,document:dom.window.document,localStorage:dom.window.localStorage,AbortController:dom.window.AbortController,scrollTo:()=>{},fetch:async()=>({ok:true,json:async()=>({sources:[]})})});
 const root=document.getElementById('host');let dispose;
 try{root.innerHTML=dashboardMarkup;dispose=initializeDashboard(root,'owner',{owner:true});root.querySelector('[data-nav="connections"]').click();let opened=0;root.addEventListener('datorama-import-request',()=>opened++);const button=root.querySelector('[data-datorama-import]');assert.equal(button.textContent,'Import report');assert.match(button.closest('details').textContent,/Datorama export/);button.click();assert.equal(opened,1);dispose();root.innerHTML=dashboardMarkup;dispose=initializeDashboard(root,'viewer');root.querySelector('[data-nav="connections"]').click();assert.equal(root.querySelector('[data-datorama-import]'),null);}finally{dispose?.();names.forEach((n,i)=>previous[i]?Object.defineProperty(globalThis,n,previous[i]):delete globalThis[n]);dom.window.close();}
});

test('dashboard exposes only source-backed reports and retains chat history and remount cleanup', async () => {
  const errors=[]; const virtualConsole=new VirtualConsole();virtualConsole.on('jsdomError',error=>errors.push(error));
  const dom = new JSDOM('<div id="host"></div>', { url: 'http://localhost/dashboard', virtualConsole });
  const { window } = dom;
  const names = ['window', 'document', 'localStorage', 'AbortController', 'scrollTo', 'fetch'];
  const previous = names.map(name => Object.getOwnPropertyDescriptor(globalThis, name));
  Object.assign(globalThis, { window, document: window.document, localStorage: window.localStorage, AbortController: window.AbortController, scrollTo: () => {}, fetch: async () => ({ ok: true, json: async () => ({ answer: 'Test reply <img src=x onerror=alert(1)>', sources: ['Fixture only'] }) }) });
  const root = document.getElementById('host');
  let dispose;
  try {
    root.innerHTML = dashboardMarkup;
    dispose = initializeDashboard(root, "test-user");
    assert.equal(root.querySelector('#view-title').textContent, 'Overview');
    assert.equal(root.querySelector('#app').textContent,'');
    for(const selector of ['#site','#range','#saved-view-form','#date-form','[data-export]','[data-page]','#drawer']) assert.equal(root.querySelector(selector),null,selector+' must be absent');
    for(const view of ['content','opportunities','keywords','measurement']) assert.equal(root.querySelector('[data-nav="'+view+'"]'),null);
    for (const key of ['acquisition','leads','connections','overview']) {
      root.querySelector('[data-nav="'+key+'"]').click();
      assert.equal(root.querySelector('#organic-live-host').hidden,key!=='overview');
      assert.equal(root.querySelector('#gsc-live-host').hidden,key!=='acquisition');
      assert.equal(root.querySelector('#organic-leads-host').hidden,key!=='leads');
      if(key==='connections') assert.match(root.querySelector('#app').textContent,/Source overview/);
      else assert.equal(root.querySelector('#app').textContent,'');
    }
    root.querySelector('.portrait-stage').click();
    assert.equal(root.querySelector('.charlie-presence').hidden, true);
    assert.equal(root.querySelector('#chat-launcher').hidden, false);
    dispose();
    assert.equal(document.body.style.overflow, '');
    root.querySelector('[data-nav="acquisition"]').click();
    assert.equal(root.querySelector('#view-title').textContent, 'Overview');
    root.innerHTML = dashboardMarkup;
    dispose = initializeDashboard(root, "test-user");
    assert.equal(root.querySelector('.charlie-presence').hidden, true, 'hidden choice survives a fresh mount');
    assert.equal(root.querySelector('.charlie-restore').hidden, false);
    root.querySelector('.charlie-restore').click();
    assert.equal(root.querySelector('.charlie-presence').hidden, false);
    assert.equal(root.querySelector('.charlie-restore').hidden, true);
    assert.equal(root.querySelector('#data-chat').hidden, true, 'restore does not open chat');
    assert.equal(localStorage.getItem('organic-charlie-hidden'), 'false');
    root.querySelector('#chat-launcher').click();
    assert.equal(root.querySelector('#data-chat').hidden, false);
    root.querySelector('#chat-input').value = 'How many sessions?';
    root.querySelector('#chat-form').dispatchEvent(new window.Event('submit', { bubbles: true, cancelable: true }));
    assert.equal(root.querySelectorAll('.chat-message.user').length, 1);
    await new Promise(resolve=>setTimeout(resolve,0));
    assert.match(root.querySelector('.chat-plain').textContent,/Test reply/);
    assert.equal(root.querySelector('.chat-plain img'),null,'model HTML is never executed');
    assert.equal(root.querySelector('#chat-form button').disabled,false);
    root.querySelector('#chat-clear').click();
    assert.equal(root.querySelectorAll('.chat-message.user').length,0);
    root.querySelector('#chat-history-toggle').click();
    assert.equal(root.querySelectorAll('.chat-history-open').length,1);
    root.querySelector('.chat-history-open').click();
    assert.match(root.querySelector('.chat-plain').textContent,/How many sessions/);
    assert.match(root.querySelector('.chat-citation').textContent,/Fixture only/);
    assert.equal(root.querySelector('.chat-plain img'),null);
    assert.equal(root.querySelector('#chat-download').disabled,false);
    dispose();
    root.innerHTML=dashboardMarkup;
    dispose=initializeDashboard(root, "test-user");
    root.querySelector('#chat-history-toggle').click();
    assert.equal(root.querySelectorAll('.chat-history-open').length,1,'conversation survives remount');
    dispose();
    root.innerHTML=dashboardMarkup;
    dispose=initializeDashboard(root, "other-user");
    root.querySelector('#chat-history-toggle').click();
    assert.equal(root.querySelectorAll('.chat-history-open').length,0,'another account does not see the saved conversation');
    dispose();
    root.innerHTML=dashboardMarkup;
    const growthHost=document.createElement('div');growthHost.id='growth-hunter-host';root.querySelector('#app').before(growthHost);
    const visibility=[];root.addEventListener('growth-visibility',event=>visibility.push(event.detail));
    dispose=initializeDashboard(root,'test-user',{growthAllowed:true});
    assert.equal(growthHost.hidden,true);
    root.querySelector('[data-nav="growth"]').click();
    assert.equal(root.querySelector('#view-title').textContent,'Growth Hunter');
    assert.equal(growthHost.hidden,false);
    assert.equal(root.querySelector('#organic-live-host').hidden,true);
    assert.equal(visibility.at(-1),true);
    root.querySelector('[data-nav="overview"]').click();
    assert.equal(growthHost.hidden,true);
    assert.equal(visibility.at(-1),false);
    assert.deepEqual(errors,[], 'dashboard events must not throw');
  } finally {
    dispose?.(); dom.window.close();
    names.forEach((name,i) => previous[i] ? Object.defineProperty(globalThis,name,previous[i]) : delete globalThis[name]);
  }
});

test('Monthly review follows dashboard access and switches independently in both navigation menus',()=>{
  const dom=new JSDOM('<div id="host"></div>',{url:'http://localhost/dashboard'});
  const {window}=dom;
  const names=['window','document','localStorage','AbortController','scrollTo','fetch'];
  const previous=names.map(name=>Object.getOwnPropertyDescriptor(globalThis,name));
  Object.assign(globalThis,{window,document:window.document,localStorage:window.localStorage,
    AbortController:window.AbortController,scrollTo:()=>{},fetch:async()=>({ok:true,json:async()=>({sources:[]})})});
  const root=document.getElementById('host');
  let dispose;
  try {
    root.innerHTML=dashboardMarkup;
    dispose=initializeDashboard(root,'test-user');
    assert.equal(root.querySelector('[data-nav="monthly"]'),null);
    dispose();
    root.innerHTML=dashboardMarkup;
    const host=document.createElement('div');
    host.id='monthly-review-host';
    root.querySelector('#app').before(host);
    dispose=initializeDashboard(root,'test-user',{growthAllowed:true});
    assert.equal(host.hidden,true);
    for (const menu of ['nav','mobile-nav']) {
      root.querySelector('#'+menu+' [data-nav="monthly"]').click();
      assert.equal(host.hidden,false);
      assert.equal(root.querySelector('#view-title').textContent,'Monthly review');
      root.querySelector('#'+menu+' [data-nav="overview"]').click();
      assert.equal(host.hidden,true);
      assert.equal(root.querySelector('#organic-live-host').hidden,false);
    }
  } finally {
    dispose?.();
    names.forEach((name,i)=>previous[i]?Object.defineProperty(globalThis,name,previous[i]):delete globalThis[name]);
    window.close();
  }
});
