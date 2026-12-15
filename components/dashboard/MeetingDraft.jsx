'use client';

import { useEffect, useState } from 'react';
import { draftError, groups, limits, maxItems, meetingOutline, moveItem, prepareDraft } from '../../lib/monthly-draft';
import s from './MonthlyReview.module.css';

const endpoint='/api/analytics/monthly/draft';
const placements={priority:'Meeting priority',supporting:'Other recommendation',excluded:'Leave out'};
const blank={group:'priority',title:'',action:'',decision:'',owner:'',measure:'',slot:'',due:''};

function Outline({draft}) {
  const outline=meetingOutline(draft);
  return <section aria-label="Meeting preview" className={s.outline}>
    <h3>{outline.headline}</h3>
    <ul>{outline.findings.map((line,i)=><li key={i}>{line}</li>)}</ul>
    {['priority','supporting'].map(group=><div key={group}>
      <h4>{groups[group]}</h4>
      {!outline[group].length && <p>No items included.</p>}
      {outline[group].map((item,i)=><article key={item.id}>
        {item.slot && <span className={s.area}>{item.slot}</span>}
        <strong>{i+1}. {item.title}</strong>
        {item.action && <p>{item.action}</p>}
        {item.decision && <p><b>Decision</b> · {item.decision}</p>}
        {item.measure && <p><b>Success measure</b> · {item.measure}</p>}
        {(item.owner || item.due) && <small>{[item.owner && 'Proposed lead — '+item.owner,item.due && 'Due '+item.due].filter(Boolean).join(' · ')}</small>}
      </article>)}
    </div>)}
    <small>Meeting text only. Check data coverage and the original figures below before presenting.</small>
  </section>;
}

function ItemEditor({item,index,total,source,update,move,remove,opened,toggle}) {
  function field(key,label,rows) {
    const props={value:item[key],maxLength:limits[key],onChange:e=>update({[key]:e.target.value})};
    return <label>{label}{rows?<textarea rows={rows} {...props}/>:<input type={key==='due'?'date':'text'} {...props}/>}</label>;
  }
  const name=item.title || 'New recommendation';
  return <article className={s.editItem}>
    <div className={s.itemHeading}>
      <button type="button" className={s.disclosure} aria-expanded={opened} onClick={toggle}>
        <span className={s.rank}>{index+1}</span><span>{name}</span><span aria-hidden="true">{opened?'−':'+'}</span>
      </button>
      <div className={s.tools}>
        <select aria-label={'Placement for '+name} value={item.group} onChange={e=>update({group:e.target.value})}>
          {Object.entries(placements).map(([key,label])=><option key={key} value={key}>{label}</option>)}
        </select>
        <button type="button" className={s.secondary} aria-label={'Move up '+name} disabled={!index} onClick={()=>move(-1)}>↑</button>
        <button type="button" className={s.secondary} aria-label={'Move down '+name} disabled={index===total-1} onClick={()=>move(1)}>↓</button>
      </div>
    </div>
    {opened && <div className={s.fields}>
      {source && <details className={s.source}>
        <summary>Original evidence · {source.area}</summary>
        <p>{source.evidence}</p>{source.context && <p>{source.context}</p>}
        {source.href && <a href={source.href} target="_blank" rel="noopener noreferrer">{source.href} ↗</a>}
      </details>}
      {field('title','Topic')}
      {field('action','Recommended action',3)}
      {field('decision','Decision needed',2)}
      {field('measure','How to measure success',2)}
      <div className={s.grid}>
        {field('slot','Agenda slot')}{field('owner','Proposed lead')}{field('due','Proposed deadline')}
      </div>
      {item.id.startsWith('custom-') && <div><button type="button" className={s.secondary} onClick={remove}>Remove custom item</button></div>}
    </div>}
  </article>;
}

function Editor({draft,setDraft,evidence}) {
  const [open,setOpen]=useState(null);
  function patch(values) { setDraft({...draft,...values}); }
  function add() {
    const id='custom-'+crypto.randomUUID();
    patch({items:[...draft.items,{...blank,id}]});
    setOpen(id);
  }
  return <div className={s.fields}>
    <label>Meeting headline<textarea rows={2} maxLength={limits.headline} value={draft.headline} onChange={e=>patch({headline:e.target.value})}/></label>
    <label>Key findings · one per line<textarea rows={6} maxLength={limits.findings} value={draft.findings} onChange={e=>patch({findings:e.target.value})}/></label>
    <p>Open a topic to edit it. Use the arrows to rank it in its group. Items left out stay in your draft.</p>
    {Object.entries(groups).map(([group,label])=>{
      const items=draft.items.filter(item=>item.group===group);
      return <section key={group} aria-label={label}>
        <div className={s.draftBar}><h4>{label} ({items.length})</h4>
          {group==='priority' && <button className={s.secondary} type="button" onClick={add} disabled={draft.items.length>=maxItems}>+ Add priority</button>}
        </div>
        {items.map((item,index)=><ItemEditor key={item.id} item={item} index={index} total={items.length}
          opened={open===item.id} toggle={()=>setOpen(open===item.id?null:item.id)} source={evidence.get(item.id)}
          update={values=>patch({items:draft.items.map(i=>i.id===item.id?{...i,...values}:i)})}
          move={step=>patch({items:moveItem(draft.items,item.id,step)})}
          remove={()=>{if (!item.title || window.confirm('Remove this item from your working draft?')) patch({items:draft.items.filter(i=>i.id!==item.id)});}}/>)}
      </section>;
    })}
  </div>;
}

function DraftPanel({report,generated,initial,onLock,reload}) {
  const [saved,setSaved]=useState(initial);
  const [draft,setDraft]=useState(initial?.draft || generated.draft);
  const [mode,setMode]=useState('closed');
  const [saving,setSaving]=useState(false);
  const [error,setError]=useState('');
  const [conflict,setConflict]=useState(false);
  const baseline=saved?.draft || generated.draft;
  const dirty=JSON.stringify(draft)!==JSON.stringify(baseline);
  const stale=draft.sourceKey!==generated.draft.sourceKey;
  const [exporting,setExporting]=useState(false);
  const [exportError,setExportError]=useState('');
  const locked=dirty || saving || exporting;
  const preview=mode==='preview';
  const closed=mode==='closed';
  useEffect(()=>{
    if (!locked) return;
    const guard=e=>{e.preventDefault();e.returnValue=true;};
    onLock(true);
    window.addEventListener('beforeunload',guard);
    return ()=>{onLock(false);window.removeEventListener('beforeunload',guard);};
  },[locked,onLock]);

  async function download() {
    if (!saved || dirty || stale || saving || exporting || conflict || !report.analysis) return;
    setExporting(true);
    setExportError('');
    try {
      const response=await fetch(endpoint+'?month='+report.month,{cache:'no-store',signal:AbortSignal.timeout(20000)});
      if (!response.ok) throw Error();
      const latest=(await response.json()).saved;
      if (!latest || latest.version!==saved.version || latest.updated_at!==saved.updated_at ||
          JSON.stringify(latest.draft)!==JSON.stringify(saved.draft)) {
        setExportError('The saved draft changed. Run the review again to load the latest version.');
        return;
      }
      const {exportPowerPoint}=await import('../../lib/monthly-powerpoint.js');
      await exportPowerPoint(report,latest,generated);
    } catch {
      setExportError('Could not download the presentation. Your draft is safe. Check your connection and retry.');
    } finally {setExporting(false);}
  }
  function close() {
    if (dirty && !window.confirm('Discard unsaved changes to this meeting draft?')) return;
    if (conflict) { reload(); return; }
    setDraft(baseline);
    setMode('closed');
    setError('');
  }
  async function save() {
    const problem=draftError(draft);
    if (problem) { setError(problem); return; }
    setExportError('');
    setSaving(true);
    setError('');
    try {
      const response=await fetch(endpoint,{
        method:'POST',headers:{'Content-Type':'application/json'},signal:AbortSignal.timeout(30000),
        body:JSON.stringify({month:report.month,version:saved?.version || 0,draft})
      });
      const data=await response.json();
      if (response.status===409) {
        setConflict(true);
        setError('A newer draft was saved elsewhere. Copy your edits before loading that version.');
        return;
      }
      if (!response.ok || !data.saved || draftError(data.saved.draft)) throw Error();
      setSaved(data.saved);
      setDraft(data.saved.draft);
      setMode('preview');
    } catch {
      setError('Could not confirm the save. Your edits are still here. Check your connection and retry.');
    } finally { setSaving(false); }
  }
  return <section className={s.draft} aria-label="Meeting draft">
    <div className={s.draftBar}>
      <div>
        <span className={s.area}>Private meeting draft · {report.month}</span>
        <h3>{closed?'Prepare for the meeting':preview?'Meeting preview':'Edit meeting draft'}</h3>
        <p role="status">{saving?'Saving…':dirty?'Unsaved changes · Save or discard before switching months.':
          saved?'Saved '+new Date(saved.updated_at).toLocaleString('en-US'):'Based on the automated review · Not saved yet'}</p>
      </div>
      <div className={s.tools}>
        {saved && <button type="button" disabled={locked || conflict || stale || !report.analysis} onClick={download}>{exporting?'Preparing PowerPoint…':'Download PowerPoint'}</button>}
        {mode!=='edit' && <button type="button" onClick={()=>setMode('edit')} disabled={saving || exporting}>Edit meeting draft</button>}
        {!preview && <button type="button" className={s.secondary} onClick={()=>setMode('preview')}>Preview</button>}
        {!closed && <button type="button" className={s.secondary} onClick={close} disabled={saving || exporting}>{conflict?'Load saved version':dirty?'Discard edits':'Close'}</button>}
      </div>
    </div>
    {exportError && <p role="alert" className={s.loss}>{exportError}</p>}
    {(!saved || dirty) && <small>Save your draft to download the PowerPoint presentation.</small>}
    {stale && <p role="alert" className={s.issue}>Source results have changed. Your text was preserved. Compare it with the automated review below. Mark sources reviewed and save to enable the PowerPoint download.</p>}
    {!closed && <>
      <fieldset disabled={saving || exporting}>
        {preview?<Outline draft={draft}/>:<Editor draft={draft} setDraft={setDraft} evidence={generated.evidence}/>}
      </fieldset>
      <div className={s.saveBar}>
        {error && <p role="alert" className={s.loss}>{error}</p>}
        <div className={s.draftBar}>
          <div className={s.tools}>
            <button type="button" disabled={saving || exporting || conflict || (!!saved && !dirty)} onClick={save}>{saving?'Saving…':'Save draft'}</button>
            <button type="button" className={s.secondary} disabled={saving || exporting} onClick={()=>setMode(preview?'edit':'preview')}>{preview?'Back to editing':'Preview draft'}</button>
          </div>
          <div className={s.tools}>
            {stale && report.analysis && <button type="button" className={s.secondary} disabled={saving || exporting}
              onClick={()=>setDraft({...draft,sourceKey:generated.draft.sourceKey})}>Mark sources reviewed</button>}
            {report.analysis && <button type="button" className={s.secondary} disabled={saving || exporting}
              onClick={()=>{if (window.confirm('Replace this working copy with the current automated findings and priorities? Your saved version stays unchanged until you save.')) {
                setDraft(generated.draft);setError('');
              }}}>Restore suggestions</button>}
          </div>
        </div>
      </div>
    </>}
  </section>;
}

export default function MeetingDraft({report,onLock}) {
  const [result,setResult]=useState(null);
  const [attempt,setAttempt]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    async function load() {
      try {
        const response=await fetch(endpoint+'?month='+report.month,{
          cache:'no-store',signal:AbortSignal.any([controller.signal,AbortSignal.timeout(20000)])
        });
        if (!response.ok) throw Error();
        const {editable,saved}=await response.json();
        if (saved && draftError(saved.draft)) throw Error();
        const generated=editable?await prepareDraft(report):null;
        if (!controller.signal.aborted) setResult({editable,saved,generated});
      } catch {
        if (!controller.signal.aborted) setResult({failed:true});
      }
    }
    load();
    return ()=>controller.abort();
  },[report,attempt]);
  function reload() {setResult(null);setAttempt(n=>n+1);}
  if (!result) return <p role="status">Checking for a saved meeting draft…</p>;
  if (result.failed) return <div className={s.card} role="alert">Could not load your meeting draft. The source review is still available. <button type="button" onClick={reload}>Retry draft</button></div>;
  if (!result.editable || (!report.analysis && !result.saved)) return null;
  return <DraftPanel report={report} initial={result.saved} generated={result.generated} onLock={onLock} reload={reload}/>;
}
