import test from 'node:test';
import assert from 'node:assert/strict';
import {inspect,findings,validPath,linkChecks,deviceQuery} from '../lib/growth-hunter/zip-analysis.js';
const p='/faqs/test-drug-plans/',url='https://www.medicarefaq.com'+p;
const html='<title>Drug plans 2027</title><main><h1>Drug plans</h1> Updated December 9, 2026 <h2>Compare options</h2>Enter your ZIP code '+ 'Testing '.repeat(40)+'</main>';
const period={start:'2026-09-19',end:'2026-12-17'};
const x={p,s:500,z:60,q:{term:'best drug plans 2026'},category:'Improve'};
test('recent refresh supersedes stale query and reconciles device counts',()=>{
 const page=inspect(p,{html,url});
 assert.ok(page.zip&&page.comparison);
 const a=findings(x,page,period,{daily:[{keys:['2026-12-09'],clicks:10},{keys:['2026-12-10'],clicks:5}],terms:[{keys:['best plans 2026']},{keys:['best plans 2027']}]},[],{results:[['Mobile',250,15,21],['Desktop',250,45,73]]});
 assert.equal(a.clicks,5);assert.equal(a.terms.length,1);assert.ok(a.recent);
 assert.ok(a.actions.some(t=>t.includes('2027-01-06')));
 assert.ok(a.actions.some(t=>t.includes('Exclude')));
 assert.ok(a.actions.some(t=>t.includes('Mobile')));
 assert.equal(a.devices.length,2);
});
test('reject unsupported paths, redirects and incomplete snapshots',()=>{
 for(const path of ['//other/','/../','/a?b/','/a\'b/','https://example.org/'])assert.equal(validPath(path),false);
 assert.throws(()=>inspect(p,{html,url:url+'redirect/'}));
 assert.throws(()=>inspect(p,{html:'',url}));
 assert.match(deviceQuery(p,period).query,/entry_device/);
 const a=findings(x,inspect(p,{html,url}),period,null,[],{results:[['Mobile',1,1,1]]});
 assert.equal(a.devices,null);assert.deepEqual(a.terms,[]);
});
test('checks actual inbound link before suggesting a link',async()=>{
 const links=await linkChecks(p,[url,url+'drug/'],async u=>({url:u,html:html.replace('<main>','<main><a href="'+p+'">Plan</a>')}));
 assert.equal(links.length,1);assert.ok(links[0].linked);
});

test('Part D excludes unrelated top lists',async()=>{
 const base='https://www.medicarefaq.com/faqs/';
 const links=await linkChecks('/faqs/top-5-medicare-prescription-drug-plans/',[base+'top-10-supplement-companies/',base+'part-d-formulary/'],async url=>({url,html}));
 assert.deepEqual(links.map(l=>l.url),[base+'part-d-formulary']);
});
