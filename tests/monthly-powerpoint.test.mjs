import {test} from 'node:test';
import assert from 'node:assert/strict';
import JSZip from 'jszip';
import {JSDOM} from 'jsdom';
import {monthlyPresentation} from '../lib/monthly-powerpoint.js';
import {reviewPeriods,measureSource,sources} from '../lib/monthly-review.js';
import {prepareDraft} from '../lib/monthly-draft.js';

const month='2026-11';
const periods=reviewPeriods(month,new Date('2026-12-15T13:00Z'));
const sections=Object.keys(sources).map(id=>measureSource(id,id==='leads'?{
  leadDataThrough:'2026-11-08',months:[{month,metrics:[{key:'eipLeads',reportedDays:8,total:98765,missingDays:22}]}]
}:null,periods));
const actions=['tracking','leads','page','citation','keyword'].map((id,i)=>({
  id,slot:['45–55 min','5–20 min','20–35 min','35–45 min','20–35 min'][i],
  title:'Topic '+id,action:'Review '+id,decision:'Who will check '+id+'?',measure:'Clicks',
  owner:'Charlie',evidence:'Source '+id,href:id==='page'?'https://www.medicarefaq.com/faqs/irmaa/':undefined
}));
const report={month,periods,sections,pages:[{page:'/faqs/irmaa/',sessions:100,quoteStarts:9,rate:99.99}],analysis:{summary:'Original headline',drivers:[],movements:[],actions},
  snapshots:[{name:'Semrush',results:[{start:'2026-11-02',end:'2026-11-02',metrics:{Tracked:547}}]},
    {name:'Otterly',results:[{issue:'Unavailable snapshot'}]}]};
const generated=await prepareDraft(report);
const saved={version:3,draft:structuredClone(generated.draft)};
saved.draft.headline='November 2026 organic growth review';
saved.draft.findings='Clicks fell 50.3%.\nVerify the missing days.';
saved.draft.items[0].due='2026-12-18';
saved.draft.items[4].group='excluded';
saved.draft.items[1].decision='Who will reconcile November?';

async function inspect(deck){
  const zip=await JSZip.loadAsync(await deck.write({outputType:'nodebuffer',compression:true}));
  const slides=zip.file(/^ppt\/slides\/slide\d+\.xml$/).sort((a,b)=>a.name.localeCompare(b.name,'en',{numeric:true}));
  const parser=new (new JSDOM('').window.DOMParser)();
  const result=[];
  for(const file of slides) {
    const doc=parser.parseFromString(await file.async('string'),'application/xml');
    assert.equal(doc.querySelector('parsererror'),null);
    for(const box of doc.getElementsByTagName('a:xfrm')) {
      const origin=box.getElementsByTagName('a:off')[0],size=box.getElementsByTagName('a:ext')[0];
      if(!origin || !size) continue;
      assert.ok(+origin.getAttribute('x') + +size.getAttribute('cx')<=12192000);
      assert.ok(+origin.getAttribute('y') + +size.getAttribute('cy')<=6858000);
    }
    result.push([...doc.getElementsByTagName('a:t')].map(n=>n.textContent).join(' '));
  }
  return {zip,result};
}
test('November PowerPoint uses saved decisions, all six timed sections, editable tables and source limitations',async()=>{
  const before=JSON.stringify([report,saved]);
  const {zip,result}=await inspect(monthlyPresentation(report,saved,generated));
  const text=result.join('\n');
  assert.deepEqual([...new Set(result.slice(1).map(s=>s.split(' min')[0]))],['0–5','5–20','20–35','35–45','45–55','55–60']);
  for(const phrase of [saved.draft.headline,'Who will reconcile November?','Clicks fell 50.3%','2026-12-18','8 of 30 days','ends before month close','Unavailable snapshot','Partial','Contact rates are withheld','9 quote starts']) assert.ok(text.includes(phrase),phrase);
  assert.doesNotMatch(text,/99.99%|Original headline|Topic keyword|98,765|NaN|undefined/);
  const xml=(await Promise.all(zip.file(/^ppt\/.*(xml|rels)$/).map(f=>f.async('string')))).join('');
  assert.match(xml,/<a:tbl>/);
  assert.match(xml,/Source tracking/);
  assert.match(xml,/medicarefaq.com\/faqs\/irmaa/);
  assert.doesNotMatch(xml,/Source keyword/);
  assert.equal(before,JSON.stringify([report,saved]));
});
test('Rejects missing or stale saves and paginates long editorial text',async()=>{
  assert.throws(()=>monthlyPresentation(report,null,generated));
  assert.throws(()=>monthlyPresentation(report,saved,{draft:{sourceKey:'changed'}}));
  const long=structuredClone(saved);
  long.draft.items[0].action='A'.repeat(2200)+' end of action';
  long.draft.findings='This is a long finding. '.repeat(200)+'end of findings';
  const {result}=await inspect(monthlyPresentation(report,long,generated));
  assert.match(result.join(' '),/end of findings/);
  assert.match(result.join(' '),/end of action/);
});
test('Charts use reported periods only, preserve zeroes and carry an editable workbook',async()=>{
  const data=structuredClone(report);
  const row=data.sections.find(s=>s.id==='traffic').rows[0];
  row.values=[{status:'reported',value:40084},{status:'reported',value:0},{status:'partial',value:98765}];
  row.changes=[null,null];
  data.pages.push({page:'/blog/example/',sessions:75,quoteStarts:1});
  const {zip,result}=await inspect(monthlyPresentation(data,saved,generated));
  const charts=zip.file(/^ppt\/charts\/chart\d+\.xml$/);
  assert.equal(charts.length,2);
  assert.equal(zip.file(/^ppt\/embeddings\/.*\.xlsx$/).length,2);
  const xml=(await Promise.all(charts.map(f=>f.async('string')))).join('');
  assert.match(xml,/<c:v>40084<\/c:v>/);
  assert.match(xml,/<c:v>0<\/c:v>/);
  assert.doesNotMatch(xml,/98765|NaN|undefined/);
  assert.match(result.join(' '),/75 eligible sessions · 1 quote start\b/);
  assert.match(result.join(' '),/Verify the missing days/);
});

test('Click attribution follows saved editorial choices and keeps the original explanation in notes',async()=>{
  const data=structuredClone(report);
  const row=data.sections.find(s=>s.id==='google').rows[0];
  row.values[0]={status:'reported',value:3016};
  const driver={source:'Google',headline:'Google · 3,056 fewer clicks',text:'Original explanation.',net:-3056,exposure:-2690,ctr:-366};
  data.analysis.drivers=[driver];
  const custom=structuredClone(saved);
  custom.draft.findings=driver.headline+' '+driver.text;
  const {result,zip}=await inspect(monthlyPresentation(data,custom,generated));
  assert.match(result.join(' '),/-2,690 -366 -3,056/);
  const notes=await Promise.all(zip.file(/^ppt\/notesSlides\/notesSlide\d+\.xml$/).map(f=>f.async('string')));
  assert.match(notes.join(' '),/Original explanation/);
  custom.draft.findings='Investigate this change first.';
  const edited=await inspect(monthlyPresentation(data,custom,generated));
  assert.match(edited.result.join(' '),/Investigate this change first/);
  assert.doesNotMatch(edited.result.join(' '),/-2,690/);
});
