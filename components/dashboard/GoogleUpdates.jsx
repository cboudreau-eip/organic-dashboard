'use client';
import {useEffect,useState} from 'react';
import {GOOGLE_STATUS_URL,relevantUpdates,updateMarkers} from '../../lib/google-updates';
export function useGoogleUpdates() {
  const [feed,setFeed]=useState(null);
  useEffect(()=>{
    const controller=new AbortController();
    fetch('/api/analytics/google-updates',{signal:controller.signal}).then(async response=>{
      if (!response.ok) throw new Error('Unavailable');
      setFeed(await response.json());
    }).catch(()=>{if(!controller.signal.aborted)setFeed({error:true});});
    return ()=>controller.abort();
  },[]);
  return feed;
}
export function GoogleUpdateNotice({feed,period}) {
  if (!period) return null;
  if (!feed || feed.error) return <p className="google-update-note">{feed?'Google update history unavailable.':'Checking Google update history…'} <a href={GOOGLE_STATUS_URL} target="_blank" rel="noreferrer">Google’s official history ↗</a></p>;
  const selected=relevantUpdates(feed.updates,period.start,period.end);
  const prior=relevantUpdates(feed.updates,period.priorStart,period.priorEnd);
  const updates=[...new Map([...selected,...prior].map(u=>[u.id,u])).values()];
  if (!updates.length) return <p className="google-update-note">No announced updates or rollout periods found in these dates in Google’s official history. <a href={GOOGLE_STATUS_URL} target="_blank" rel="noreferrer">View source ↗</a></p>;
  return <details className="google-update-notice"><summary>Google update context · {updates.map(u=>`${u.name}: ${u.status}`).join(' · ')}</summary>
    <ul>{updates.map(u=><li key={u.id}><span className="google-update-status" data-status={u.status}>{u.status}</span> <a href={u.url} target="_blank" rel="noreferrer">{u.name} ↗</a><span>{u.start?`Rollout: ${u.start} – ${u.end||'ongoing'}`:`Announced ${u.announced} · rollout has not started`}</span><small>{selected.some(x=>x.id===u.id)?'Selected period':''}{selected.some(x=>x.id===u.id)&&prior.some(x=>x.id===u.id)?' · ':''}{prior.some(x=>x.id===u.id)?'Comparison period':''}</small></li>)}</ul>
    <p>Statuses reflect the latest official record, not status at the end of your selected dates. Google dates use Pacific time. Feed refreshes hourly; last retrieved {new Date(feed.retrievedAt).toLocaleString()}. Timing alone does not prove an update caused a traffic change. Overview includes other organic search engines.</p>
  </details>;
}
export function GoogleUpdateMarkers({feed,dates,x,top,bottom}) {
  if (!feed?.updates) return null;
  return <g>{updateMarkers(feed.updates,dates).map(u=><g key={u.id}><title>{u.name}: {u.status}. {u.start?`Rollout ${u.start} to ${u.end||'ongoing'}`:`Announced ${u.announced}; rollout not started`}. Selected period only.</title>
    {u.start?<rect x={x(u.first)} y={top} width={Math.max(2,x(u.last)-x(u.first))} height={bottom-top} fill="#8b6aba" opacity="0.13"/>:<line x1={x(u.first)} x2={x(u.first)} y1={top} y2={bottom} stroke="#68798d" strokeDasharray="2 4"/>}
    {u.completion>=0&&<><line x1={x(u.completion)} x2={x(u.completion)} y1={top} y2={bottom} stroke="#76529c" strokeDasharray="5 3"/><circle cx={x(u.completion)} cy={top+4} r="4" fill="#76529c"/></>}
  </g>)}</g>;
}
export function GoogleUpdateLegend() {
  return <p className="google-update-note">Google updates, selected period only: <span>▧ rollout window</span> · <span>● dashed line: completed</span> · <span>┊ dotted line: announcement only</span>. Comparison-period updates are listed in Google update context. Dates use Pacific time.</p>;
}
