import test from 'node:test';
import assert from 'node:assert/strict';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';
import {JSDOM} from 'jsdom';
import ReportingDates,{reportRange} from '../components/dashboard/ReportingDates.js';
const render=props=>new JSDOM(renderToStaticMarkup(React.createElement(ReportingDates,props))).window.document;
test('report dates preserve source labels and do not infer completeness or timezone',()=>{
 const doc=render({source:'Bing',start:'2026-11-10',end:'2026-12-07',priorStart:'2026-10-13',priorEnd:'2026-11-09',coverage:'20/28 current days · 0/28 comparison days',timezone:'Bing date labels'});
 assert.deepEqual([...doc.querySelectorAll('dt')].map(n=>n.textContent),['Reporting period','Comparison period','Data coverage']);
 assert.deepEqual([...doc.querySelectorAll('dd')].map(n=>n.textContent),['2026-11-10 – 2026-12-07','2026-10-13 – 2026-11-09','20/28 current days · 0/28 comparison days']);
 assert.ok(!doc.body.textContent.includes('Complete'));
});
test('missing bounds stay unavailable and never become a fabricated comparison',()=>{
 assert.equal(reportRange('2026-12-01',null),'Unavailable');
 const doc=render({source:'Semrush',start:'2026-12-07',end:'2026-12-07'});
 assert.deepEqual([...doc.querySelectorAll('dd')].map(n=>n.textContent),['2026-12-07','No comparison selected','Coverage not supplied']);
 const partial=render({source:'Google',priorStart:'2026-11-01'});
 assert.equal(partial.querySelectorAll('dd')[1].textContent,'Unavailable');
});
test('sub-day timestamps and overlapping snapshot notices are retained verbatim',()=>{
 const doc=render({source:'PostHog',start:'Dec 8, 2026, 10:00 AM',end:'Dec 9, 2026, 10:00 AM',timezone:'America/New_York',note:'Reporting dates do not establish complete tracking.'});
 assert.match(doc.body.textContent,/10:00 AM/);
 assert.ok(doc.body.textContent.includes('America/New_York'));
 assert.match(doc.querySelector('.reporting-dates-note').textContent,/do not establish complete tracking/);
});
