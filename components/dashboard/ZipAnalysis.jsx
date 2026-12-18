'use client';
import {useState,useEffect} from 'react';

const endpoint='/api/zip-opportunities';
const rate=(z,s)=>s?(100*z/s).toFixed(1)+'%':'—';
const date=v=>new Date(v).toLocaleString();
function Analysis({a}){
  const {page,baseline:b,period}=a;
  return <>
    <h3>{a.recent?'Monitor the recent update':'Recommended next steps'}</h3>
    <p><b>{page.title}</b><br/>Updated {page.modified||'date unavailable'} · {page.zip?'ZIP invitation found':'ZIP invitation unconfirmed'} · {page.comparison?'Comparison heading found':'Comparison heading unconfirmed'}</p>
    {a.google&&page.modified&&<p>{a.googleDays} days with Google data after the update in this window{a.googleDays?' · '+a.clicks+(a.clicks===1?' click':' clicks'):''}. Changes in traffic alone cannot establish the effect of an edit.</p>}
    <ol>{a.actions.map(action=><li key={action}>{action}</li>)}</ol>
    <details><summary>ZIP performance by device</summary>
      <p>{period.start} – {period.end} · {b.z} ZIP sessions from {b.s} organic entries ({rate(b.z,b.s)}). Latest 28 days · {b.y} from {b.t} ({rate(b.y,b.t)}).</p>
      {a.devices?a.devices.map(([name,s,z,i])=><p key={name}><b>{name||'Other'}</b> · {z} of {s} submitted a ZIP ({rate(z,s)}) · {i} sessions with an autocaptured interaction</p>):<p>Device totals could not be matched to this snapshot.</p>}
      <small>Interactions can occur anywhere in the session. ZIP submissions do not establish lead quality or which button was used.</small>
      <p>At this 90-day rate, 100 additional comparable visits would produce about {Math.round(100*b.z/b.s)} ZIP sessions. This is a scenario, not a forecast.</p>
    </details>
    <details><summary>Search terms and ranking evidence</summary>
      <p>{a.google?'Google · '+a.google.start+' – '+a.google.end+' · Buying queries among up to 500 page results, excluding older years':'Google page report unavailable'}</p>
      {a.terms.map(t=><p key={t.term}><b>{t.term}</b> · {t.clicks} clicks · {t.impressions} impressions · average position {t.position.toFixed(1)}</p>)}
      {a.google&&!a.terms.length&&<p>No matching buying terms in this sample.</p>}
      {b.bing&&<p>Bing · {a.bingPeriod.first} – {a.bingPeriod.last} · {b.bing.clicks} clicks on {b.bing.impressions} impressions</p>}
      {b.keywords.map((k,i)=><p key={i}>Semrush · {k.engine} {k.device} · {k.term} · #{k.rank} on {k.date}</p>)}
    </details>
    <details><summary>Live page and internal links</summary>
      <p>{page.description||'No meta description detected.'}</p>
      <p>{[page.h1,...page.headings].join(' · ')}</p>
      <p>Related landing pages checked for links to this opportunity</p>
      {!a.links.length&&<p>No related page could be confirmed.</p>}
      {a.links.map((l,i)=><p key={i}><a target="_blank" rel="noreferrer" href={l.url}>{l.title} ↗</a> · {l.linked?'Link found':l.limited?'Partial scan':'No link detected in inspected HTML'}</p>)}
    </details>
    <details><summary>External comparison sources ({a.external.length})</summary>
      <p>{a.external.length?'Compare these search excerpts with the page headings. Search results do not establish competitor rankings.':'External search returned no usable sources. Competitor coverage remains unverified.'}</p>
      {a.external.map(e=><p key={e.url}><a href={e.url} target="_blank" rel="noreferrer">{e.title} ↗</a><br/>{e.text||'Title only'}</p>)}
    </details>
  </>;
}
export default function ZipAnalysis({x}){
  const [rows,setRows]=useState([]),[busy,setBusy]=useState('Loading saved analyses…'),[error,setError]=useState(''),[index,setIndex]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    fetch(endpoint+'?path='+encodeURIComponent(x.p),{cache:'no-store',signal:controller.signal})
      .then(async r=>{const body=await r.json();if(!r.ok)throw Error();if(!controller.signal.aborted)setRows(body.history)})
      .catch(()=>{if(!controller.signal.aborted)setError('Could not load history. Reopen the page to retry.')})
      .finally(()=>{if(!controller.signal.aborted)setBusy('')});
    return ()=>controller.abort();
  },[x.p]);
  async function analyze(){
    setBusy('Checking the live page, ZIP activity and search evidence…');setError('');
    try{
      const response=await fetch(endpoint,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({path:x.p})});
      const body=await response.json();
      if(!response.ok){setError(body.error||'Analysis unavailable.');return;}
      setRows([body.analysis,...rows].slice(0,10));setIndex(0);
    }catch{setError('Connection interrupted. Reopen the opportunity to check the saved result.');}
    finally{setBusy('');}
  }
  const row=rows[index];
  return <section aria-label="Page analysis">
    <div className="zo-call">
      <button disabled={!!busy} onClick={analyze}>{row?'Reanalyze opportunity':'Analyze opportunity'}</button>
      <p role="status">{busy||(row?'Saved '+date(row.created_at):'Check the live article and save recommendations. No website changes.')}</p>
      {error&&<p role="alert">{error}</p>}
      {rows.length>1&&<label>Saved analyses <select value={index} onChange={e=>setIndex(Number(e.target.value))}>{rows.map((r,i)=><option key={r.id} value={i}>{date(r.created_at)}</option>)}</select></label>}
    </div>
    {row?<Analysis a={row.payload}/>:<p><b>Initial ranking suggestion</b><br/>{x.next}</p>}
  </section>;
}
