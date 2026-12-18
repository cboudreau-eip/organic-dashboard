import test from 'node:test';
import assert from 'node:assert/strict';
import {JSDOM} from 'jsdom';
import {mountZipReview,verifyReview} from '../components/dashboard/zip-review.js';

test('ZIP demo rejects unrecognized files and leaves the dashboard untouched',async()=>{
 const {window}=new JSDOM('<main><div id="app">report</div></main>',{url:'https://example.test'});
 const root=window.document.querySelector('main');
 const ctl=new AbortController();
 const show=mountZipReview(root,ctl.signal);
 const host=root.querySelector('#zip-review-host');
 assert.ok(host.hidden);
 show(true);
 assert.equal(host.hidden,false);
 const frame=host.querySelector('iframe');
 assert.ok(!frame.getAttribute('sandbox').includes('allow-same-origin'));
 assert.equal(await verifyReview('untrusted'),false);
 const picker=host.querySelector('[type=file]');
 Object.defineProperty(picker,'files',{value:[{text:async()=>'<script>alert(1)</script>'}]});
 await picker.onchange();
 assert.equal(frame.hasAttribute('srcdoc'),false);
 assert.match(host.querySelector('[role=status]').textContent,/original/);
 show(false);
 assert.ok(host.hidden);
 ctl.abort();
 assert.equal(root.textContent,'report');
 window.close();
});
