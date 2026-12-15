import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {PGlite} from '@electric-sql/pglite';
import {draftError,moveItem,meetingOutline,prepareDraft} from '../lib/monthly-draft.js';
import {draftHandlers} from '../lib/monthly-draft-handlers.js';
import {authorizeGrowth} from '../lib/growth-hunter/access.js';

const month='2026-11',now=()=>new Date('2026-12-15T16:00:00Z');
const origin=()=>'https://example.org';
const url=origin()+'/api/analytics/monthly/draft';
const alice='11111111-1111-4111-8111-111111111111';
const bob='22222222-2222-4222-8222-222222222222';
const report={
  month,sections:[],snapshots:[],pages:[],
  analysis:{summary:'Google clicks fell by 3,056',movements:['Bing clicks declined'],drivers:[],
    actions:['page','leads','tracking','query'].map(id=>({id,title:id,action:'Review '+id,
      owner:'Charlie',decision:'Who will review?',measure:'Clicks',slot:'5–20 min',evidence:'Original '+id}))}
};
const {draft}=await prepareDraft(report);

test('November outline preserves the source, ranks within groups and excludes omitted recommendations',async()=>{
  const copy=structuredClone(draft);
  copy.items[1].group='excluded';
  copy.items=moveItem(copy.items,copy.items[2].id,-1);
  const outline=meetingOutline(copy);
  assert.deepEqual(outline.priority.map(i=>i.title),['tracking','page']);
  assert.deepEqual(outline.supporting.map(i=>i.title),['query']);
  assert.equal(report.analysis.actions[0].title,'page');
  assert.equal(draftError(copy),'');
  assert.ok(draftError({...copy,sections:[]}));
  assert.ok(draftError({...copy,items:[...copy.items,copy.items[0]]}));
  copy.items[0].due='2026-11-31';
  assert.ok(draftError(copy));
  const fresh=structuredClone(report);
  fresh.generatedAt=now().toISOString();
  assert.equal((await prepareDraft(fresh)).draft.sourceKey,draft.sourceKey);
  fresh.analysis.actions[0].evidence='Other URL';
  const changed=await prepareDraft(fresh);
  assert.notEqual(changed.draft.sourceKey,draft.sourceKey);
  assert.ok(!changed.evidence.has(draft.items[0].id));
  assert.ok(changed.evidence.has(draft.items[1].id));
});

test('Draft route checks user, reporting month, origin, version and payload before saving',async()=>{
  let role='analyst',saved=null;
  const client={
    auth:{getUser:async()=>({data:{user:{id:alice,email:'alice@example.org',email_confirmed_at:'2025-01-01'}}})},
    rpc:async()=>({data:role}),
    from(table) {
      assert.equal(table,'monthly_meeting_drafts');
      const filters={};
      let update,insert;
      return {
        select(){return this;},eq(key,val){filters[key]=val;return this;},
        update(data){update=data;return this;},insert(data){insert=data;return this;},
        maybeSingle(){
          if(insert){
            assert.deepEqual(Object.keys(insert).sort(),['draft','month']);
            if(saved) return {error:{code:'23505'}};
            saved={draft:insert.draft,version:1};
          } else {
            assert.equal(filters.user_id,alice);
            assert.equal(filters.month,month);
            if(update) {
              if(filters.version!==saved.version) return {data:null};
              saved={draft:update.draft,version:saved.version+1};
            }
          }
          return {data:saved};
        }
      };
    }
  };
  const {GET,POST}=draftHandlers({access:op=>authorizeGrowth(client,true,op),origin,now});
  const get=(m=month)=>GET(new Request(url+'?month='+m));
  const post=(values={},host=origin())=>POST(new Request(url,{method:'POST',headers:{'Content-Type':'application/json',origin:host},
    body:JSON.stringify({version:0,month,draft,...values})}));
  assert.equal((await get('2026-12')).status,400);
  assert.equal((await post({month:'2026-12'})).status,400);
  assert.equal((await post({},'https://elsewhere.example')).status,403);
  assert.equal((await post({draft:{...draft,headline:''}})).status,400);
  assert.equal((await post({draft:{...draft,findings:'x'.repeat(500001)}})).status,413);
  assert.equal(saved,null);
  assert.equal((await post()).status,200);
  assert.equal((await post()).status,409);
  assert.equal((await post({version:1,draft:{...draft,headline:'New findings'}})).status,200);
  assert.equal((await post({version:1})).status,409);
  const response=await get();
  assert.match(response.headers.get('cache-control'),/no-store/);
  assert.equal((await response.json()).saved.draft.headline,'New findings');
  role='viewer';
  assert.deepEqual(await (await get()).json(),{editable:false,saved:null});
  assert.equal((await post()).status,403);
  role=null;
  assert.equal((await get()).status,403);
});

test('Database isolates November from other months and users, and increments a protected version',async()=>{
  const db=new PGlite();
  try {
    await db.exec("create role authenticated;create role anon;create schema auth;create table auth.users(id uuid primary key);"+
      "insert into auth.users values ('"+alice+"'),('"+bob+"');grant usage on schema auth,public to authenticated;"+
      "create function auth.uid() returns uuid language sql stable as $$select current_setting('test.uid',true)::uuid$$;"+
      "create function public.growth_access() returns text language sql stable as $$select current_setting('test.access',true)$$;");
    await db.exec(await readFile('supabase/migrations/20261215120000_monthly_meeting_drafts.sql','utf8'));
    await db.exec("set role authenticated;set test.access='analyst';set test.uid='"+alice+"';");
    const insert=m=>db.query('insert into monthly_meeting_drafts(month,draft) values($1,$2) returning version',[m,draft]);
    const rows=async()=> (await db.query('select * from monthly_meeting_drafts order by month')).rows;
    assert.equal((await insert(month)).rows[0].version,1);
    await assert.rejects(insert(month),/duplicate/);
    await insert('2026-10');
    await db.query('update monthly_meeting_drafts set draft=$1 where month=$2 and version=1',[{...draft,headline:'Edited'},month]);
    assert.deepEqual((await rows()).map(row=>[row.version,row.draft.headline]),[[1,draft.headline],[2,'Edited']]);
    await assert.rejects(db.exec('update monthly_meeting_drafts set version=9'),/permission denied/);
    await assert.rejects(db.exec('delete from monthly_meeting_drafts'),/permission denied/);
    await db.exec("set test.uid='"+bob+"';set test.access='admin';");
    assert.equal((await rows()).length,0);
    await insert(month);
    await db.exec("set test.access='viewer';");
    await assert.rejects(insert('2026-09'),/row-level security/);
    assert.equal((await rows()).length,0);
    await db.exec("set test.uid='"+alice+"';set test.access='analyst';");
    assert.equal((await rows())[1].draft.headline,'Edited');
  } finally {await db.close();}
});
