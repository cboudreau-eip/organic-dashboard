'use client';
import {useEffect,useRef,useState} from 'react';
import {categories,factors,weights} from '../../lib/growth-hunter/zip.js';
import './zip-opportunities.css';

const num=n=>n.toLocaleString('en-US');
const rate=r=>(r*100).toFixed(1)+'%';
function title(p){
  const parts=p.split('/').filter(Boolean);
  if(!parts.length)return 'Home page';
  const slug=parts.at(-1);
  const name=/^plan-[gnf]$/.test(slug)&&parts.length>2?parts.slice(-2).join(' · '):slug;
  return name.replaceAll('-',' ').replace(/\b\w/g,c=>c.toUpperCase());
}
function reason(x){
  if(x.category==='Protect')return x.loss>0?'ZIP pace down '+rate(x.loss/x.prior):'High ZIP volume with declining entry traffic';
  if(x.category==='Convert')return num(x.t)+' recent visits · '+rate(x.y/x.t)+' ZIP rate';
  if(x.category==='Create')return 'Asset idea · '+x.q.term;
  return x.q?x.q.term+' · '+num(x.q.impressions)+' Google impressions':x.keywords.length?'Tracked term · '+x.keywords[0].term:'Bing page visibility';
}
function Evidence({x,close,move,first,last}){
  const dialog=useRef(null);
  useEffect(()=>{dialog.current.showModal();},[]);
  useEffect(()=>{dialog.current.scrollTop=0;},[x.p]);
  return <dialog ref={dialog} onClose={close} aria-label="Opportunity details">
    <div className="zo-bar"><b>#{x.n} · {x.category} · {x.score.toFixed(1)}/100</b><button onClick={close}>Close ×</button></div>
    <h2>{title(x.p)}</h2><a href={'https://www.medicarefaq.com'+x.p} target="_blank" rel="noopener noreferrer">{x.p} ↗</a>
    <div className="zo-call"><b>Recommended action</b><p>{x.next}</p></div>
    <h3>Why this page</h3><p>{reason(x)}</p>
    <p>90 days · {num(x.z)} ZIP sessions from {num(x.s)} entries ({rate(x.rate)})<br/>
    Latest 28 days · {num(x.y)} from {num(x.t)} {x.t>0&&'('+rate(x.y/x.t)+')'}<br/>
    Previous 62 days · {num(x.z-x.y)} ZIP sessions, equivalent to {x.prior.toFixed(1)} per 28 days.</p>
    {x.s<100&&<p>Small sample. Validate before committing work.</p>}
    <h3>Search evidence</h3>
    {x.q&&<p>Google · “{x.q.term}” · {num(x.q.impressions)} impressions, {num(x.q.clicks)} clicks, position {x.q.position?.toFixed(1)}</p>}
    <p>Bing · {x.bing?num(x.bing.clicks)+' clicks on '+num(x.bing.impressions)+' impressions across reported weeks':'No matching page row'}</p>
    <details><summary>Semrush positions on this page ({x.keywords.length} shown)</summary>
      {!x.keywords.length&&<p>No ranked URL match in the available snapshots.</p>}
      {x.keywords.map((k,i)=><p key={i}>{k.engine} {k.device} · #{k.rank} · {k.term} · {k.date}</p>)}
    </details>
    <details><summary>Score breakdown</summary>{factors.map((f,i)=><div className="zo-bar" key={f}>{f}<b>{x.points[i].toFixed(1)}</b></div>)}</details>
    <p className="zo-muted">ZIPs are attributed to the landing page. Confirm lead quality separately. Seasonality and tracking changes can affect the comparison.</p>
    <div className="zo-bar"><button disabled={first} onClick={()=>move(-1)}>← Previous</button><button disabled={last} onClick={()=>move(1)}>Next →</button></div>
  </dialog>;
}

function Results({data:d,refresh}){
  const [mode,setMode]=useState('Balanced'),[cat,setCat]=useState('All'),[search,setSearch]=useState(''),[index,select]=useState(null);
  const items=new Map(d.items.map(x=>[x.p,x]));
  const all=d.lists[mode].map((x,i)=>({...items.get(x.p),...x,n:i+1}));
  const shown=all.filter(x=>(cat==='All'||cat===x.category)&&[title(x.p),x.p,x.q?.term,...x.keywords.map(k=>k.term)].join(' ').toLowerCase().includes(search.trim().toLowerCase()));
  const {s,z,t,y}=d.totals,partial=!d.google||!d.bing||!d.semrush.length;
  return <>
    <div className="zo-bar"><div><h1>ZIP Opportunities</h1><span>Organic entries · {d.period.start} – {d.period.end} · Eastern time</span></div><button onClick={refresh}>Refresh analysis</button></div>
    <div className="zo-cards">{[['Sessions',num(s)],['ZIP sessions',num(z)],['ZIP rate',rate(z/s)],['Last 28 days',rate(y/t)]].map(([label,value])=><div key={label}>{label}<strong>{value}</strong></div>)}</div>
    <details open={partial}><summary>{partial?'Limited search evidence':'Data coverage'} · Checked {num(d.checked)} pages · {new Date(d.generated).toLocaleString()}</summary>
      <p>PostHog · Organic CDN entry sessions with a ZIP submission at or after the first eligible page view. Recent period starts {d.period.recent}. A ZIP session is not a confirmed lead.</p>
      <p>Google Search Console · {d.google?d.google.start+' – '+d.google.end+' Pacific · '+num(d.google.count)+' query and page rows'+(d.google.limited?' (row limit reached)':''):'Unavailable'}</p>
      <p>Bing Webmaster Tools · {d.bing?d.bing.weeks+' weekly page reports dated '+d.bing.first+' – '+d.bing.last:'Unavailable'}</p>
      <p>Semrush · {d.semrush.length?d.semrush.map(v=>v.engine+' '+v.device+' '+v.location+' · '+v.count+' terms through '+v.end).join(' / '):'No saved report available'}. Uses saved snapshots. Missing rows do not establish a zero rank.</p>
    </details>
    {shown.length>0&&<div className="zo-call zo-bar"><b>Start here · {title(shown[0].p)}</b><button onClick={()=>select(0)}>Review opportunity →</button></div>}
    <div className="zo-box">
      <div className="zo-bar"><h2>Top {all.length||25}</h2><label>Prioritize <select value={mode} onChange={e=>setMode(e.target.value)}>{Object.keys(weights).map(m=><option key={m}>{m}</option>)}</select></label></div>
      <div className="zo-bar"><div className="zo-tabs">{['All',...categories].map(c=><button key={c} aria-pressed={cat===c} onClick={()=>setCat(c)}>{c} {all.filter(x=>c==='All'||x.category===c).length}</button>)}</div>
      <input type="search" aria-label="Search opportunities" placeholder="Search topics or pages" value={search} onChange={e=>setSearch(e.target.value)}/></div>
      <div className="zo-bar"><span aria-live="polite">{shown.length} of {all.length} · 90-day totals</span><button onClick={()=>{setMode('Balanced');setCat('All');setSearch('')}}>Reset</button></div>
      <div className="zo-line zo-labels"><span>#</span><span>Opportunity</span><span>Action</span><span>Visits</span><span>ZIPs</span><span>ZIP rate</span><span>Score</span></div>
      {!shown.length&&<p>{all.length?'Reset filters to see all ranked opportunities.':'No pages met the evidence thresholds. Check source coverage above.'}</p>}
      {shown.map((x,i)=><button className="zo-line" key={x.p} onClick={()=>select(i)}>
        <span>{x.n}</span><span><b>{title(x.p)}</b><small>{reason(x)}</small></span><span className={'zo-tag '+x.category}>{x.category}</span>
        <span>{num(x.s)}</span><span>{num(x.z)}</span><span>{rate(x.rate)}</span><b>{x.score.toFixed(1)}</b>
      </button>)}
    </div>
    <details><summary>How the ranking works</summary><p>Current weights · {factors.map((f,i)=>f+' '+weights[mode][i]+'%').join(' · ')}. Scores express relative priority, not expected leads.</p>
      <p>Rates blend in 100 sessions at the site average. Existing pages need 50 visits and 10 ZIPs, or 40 ZIPs outside shopping topics. Protect highlights lost ZIP pace or valuable pages losing traffic. Convert highlights testing volume. Improve uses search visibility. Create suggests new assets for low-click comparison queries with at least 30 visits and two ZIPs on the matched page. Check for existing content first.</p>
      <p>Intent is inferred from terms and URLs. Small samples are discounted. Up to three slots per category are reserved before filling remaining places by score. Missing search evidence can lower a score.</p></details>
    {shown[index]&&<Evidence x={shown[index]} close={()=>select(null)} first={index===0} last={index===shown.length-1} move={n=>select(index+n)}/>}
  </>;
}

export default function ZipOpportunities({active}){
  const [data,setData]=useState(null),[error,setError]=useState(''),[reload,setReload]=useState(0);
  const [started,setStarted]=useState(false);
  useEffect(()=>{if(active)setStarted(true)},[active]);
  useEffect(()=>{
    if(!started)return;
    const controller=new AbortController();
    setData(null);setError('');
    fetch('/api/zip-opportunities'+(reload?'?refresh=1':''),{cache:'no-store',signal:controller.signal})
      .then(async res=>{const body=await res.json();if(!controller.signal.aborted){
        if(res.ok)setData(body);else setError(body.error||'Analysis unavailable.');
      }}).catch(()=>{if(!controller.signal.aborted)setError('Unable to load opportunities. Check your connection and retry.')});
    return ()=>controller.abort();
  },[started,reload]);
  const refresh=()=>setReload(n=>n+1);
  return <section className="zip-live" aria-label="ZIP Opportunities">
    {error?<div className="zo-box" role="alert"><p>{error}</p><button onClick={refresh}>Retry</button></div>:data?<Results data={data} refresh={refresh}/>:<p role="status">Comparing organic ZIP sessions and matching search data…</p>}
  </section>;
}
