'use client';
import {useEffect,useState} from 'react';
import {updateComparisonWindows} from '../../lib/gsc/update-comparison';
import {displayMetric,changeLabel} from '../../lib/gsc/report';
import GscComparisonTable from './GscComparisonTable';
const metrics=[['clicks','Clicks'],['impressions','Impressions'],['ctr','CTR'],['position','Average position']];
function Values({current,previous}) {
  return <dl>{metrics.map(([key,label])=><div key={key}><dt>{label}</dt><dd>{displayMetric(current[key],key)}{previous&&<small>{changeLabel(current[key],previous[key],key)}</small>}</dd></div>)}</dl>;
}
export default function GoogleUpdateComparison({feed,latest,sourceError,onRetrySource}) {
  const [selected,setSelected]=useState('');
  const [attempt,setAttempt]=useState(0);
  const [state,setState]=useState({});
  const update=feed?.updates?.find(item=>item.id===selected);
  const windows=updateComparisonWindows(update,latest);
  const requestKey=JSON.stringify(windows.phases);
  useEffect(()=>{
    const phases=JSON.parse(requestKey);
    if(!selected||!phases.length)return;
    const controller=new AbortController();
    setState({selected,requestKey});
    Promise.all(phases.map(async phase=>{
      try{
        const response=await fetch(`/api/analytics/search?${new URLSearchParams(phase.selection)}`,{signal:controller.signal,cache:'no-store'});
        const data=await response.json();
        if(!response.ok)throw new Error(data.error||'Comparison could not be loaded.');
        return {...phase,data};
      }catch(error){return {...phase,error:error.message};}
    })).then(results=>{if(!controller.signal.aborted)setState({selected,requestKey,results});});
    return ()=>controller.abort();
  },[selected,requestKey,attempt]);
  const results=state.selected===selected&&state.requestKey===requestKey?state.results:null;
  const during=results?.find(item=>item.key==='during');
  return <section className="google-comparison card" aria-labelledby="google-comparison-title">
    <h3 id="google-comparison-title">Compare a Google update</h3>
    <p>See Google search traffic before, during and after a rollout. Your regular GSC report below keeps its own dates.</p>
    <label htmlFor="google-update-select">Google update</label>
    <select id="google-update-select" value={selected} onChange={e=>setSelected(e.target.value)} disabled={!feed?.updates}>
      <option value="">Choose an update</option>{feed?.updates?.map(item=><option key={item.id} value={item.id}>{item.name} · {item.status}</option>)}
    </select>
    {feed?.error&&<p role="status">Google’s update list is unavailable. Reload the dashboard to retry.</p>}
    {update&&<>
      <p><strong>{update.status}</strong> · <a href={update.url} target="_blank" rel="noreferrer">Google’s official record ↗</a>{update.start&&` · Rollout ${update.start} – ${update.end||'ongoing'}`}</p>
      {!latest&&sourceError&&update.start?<p role="alert">GSC could not load its finalized-data date. <button type="button" className="button" onClick={onRetrySource}>Retry GSC data</button></p>:<p role="status">{windows.message}</p>}
      {windows.phases.length>0&&!results&&<p role="status">Loading before, during and after traffic…</p>}
      {results&&<>
        <div className="google-comparison-phases">
          <article><h4>Before rollout</h4><p>{windows.phases[0].selection.priorStart} – {windows.phases[0].selection.priorEnd} · {windows.phases[0].days} days</p>
            {during?.data?<Values current={during.data.previous}/>:<p>Baseline unavailable until the during comparison loads.</p>}
          </article>
          {['during','after'].map(key=>{const phase=results.find(item=>item.key===key);return <article key={key}>
            <h4>{key==='during'?'During rollout':'After rollout'}{phase?.early?' · Early results':''}</h4>
            {!phase?<p>{update.end?'No finalized post-update data yet.':'Available once rollout completes.'}</p>:<>
              <p>{phase.start} – {phase.end} · {phase.days} days</p>
              {phase.error?<p role="alert">{phase.error}</p>:<>
                <Values current={phase.data.current} previous={phase.data.previous}/>
                <p className="google-update-note">Compared with {phase.selection.priorStart} – {phase.selection.priorEnd} ({phase.days} days before rollout).</p>
                {key==='after'&&phase.early&&<details><summary>View matched shorter baseline</summary><Values current={phase.data.previous}/></details>}
              </>}
            </>}
          </article>;})}
        </div>
        <button className="button" type="button" onClick={()=>setAttempt(n=>n+1)}>Refresh update comparison</button>
        {results.filter(p=>p.data).map(phase=><details className="google-comparison-evidence" key={phase.key}>
          <summary>{phase.key==='during'?'During':'After'} rollout: pages and queries that changed</summary>
          {['pages','queries'].map(kind=><GscComparisonTable key={`${selected}-${phase.key}-${kind}-${attempt}`} title={`${kind==='pages'?'Page':'Query'} changes around this update`} dimension={kind==='pages'?'Page':'Query'} rows={phase.data.comparisons[kind]} coverage={phase.data.coverage[kind]} limit={phase.data.coverage.limit} period={phase.data.period}/>)}
        </details>)}
        <p className="google-update-note">Finalized GSC data through {latest} · Pacific dates · Results cached up to 15 minutes. Changes compare equal-length periods. CTR changes are percentage points; lower average position is better. Missing page/query rows are not assumed to be zero.</p>
      </>}
      <details><summary>How to interpret this comparison</summary><p>Before ends the day before rollout. During includes the start and completion dates. After starts the next day and is capped at the rollout’s length. Early comparisons use an equally long baseline immediately before rollout, so the after baseline may differ from the full Before card.</p><p>These are observed changes, not proof of an algorithm’s impact. Weekday mix, holidays, seasonal demand, site edits and overlapping updates can affect results. Older updates may be outside GSC’s 16-month history; unavailable periods remain unavailable.</p>
      {feed?.updates?.filter(other=>other.id!==update.id&&other.start&&windows.phases.some(p=>other.start<=p.end&&(!other.end||other.end>=p.selection.priorStart))).map(other=><p key={other.id}>Another rollout overlaps these dates: <a href={other.url} target="_blank" rel="noreferrer">{other.name}</a>.</p>)}
      </details>
    </>}
  </section>;
}
