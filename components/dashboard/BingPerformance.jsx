'use client';
import {useEffect,useState} from 'react';
import CollapsibleSection from './CollapsibleSection';
import BingComparison from './BingComparison';
import WeeklyTable from './BingWeeklyTable';
import {bingPeriod,bingComparison} from '../../lib/bing/report';
const number=value=>value==null?'Unavailable':value.toLocaleString();
const percent=value=>value==null?'Unavailable':(value*100).toFixed(2)+'%';
export default function BingPerformance() {
  const [data,setData]=useState(null),[error,setError]=useState(''),[attempt,setAttempt]=useState(0),[days,setDays]=useState('28'),[compare,setCompare]=useState('previous');
  useEffect(()=>{
    const controller=new AbortController();setError('');setData(null);
    (async()=>{try{const response=await fetch('/api/analytics/bing',{signal:controller.signal,cache:'no-store'});const result=await response.json();if(!response.ok)throw new Error(result.error||'Bing report unavailable.');if(!controller.signal.aborted)setData(result);}catch(e){if(!controller.signal.aborted)setError(e.message);}})();
    return()=>controller.abort();
  },[attempt]);
  const period=data?bingPeriod(data.daily,days):null;
  const comparison=data?bingComparison(data.daily,days,compare):null;
  return <CollapsibleSection className="organic-live bing-performance" title="MedicareFAQ Bing performance" level={2} header={<div><span className="organic-badge">BING WEBMASTER TOOLS</span><h2>MedicareFAQ Bing performance</h2><p>MedicareFAQ.com · Bing-reported search traffic</p></div>}>
    <p>Bing’s traffic API includes Web, Chat, News, Images, Videos and Knowledge Panel. These totals are not a web-only equivalent of GSC or a count of Copilot citations.</p>
    <div className="bing-controls"><label>Traffic period<select value={days} onChange={e=>setDays(e.target.value)}><option value="7">Last 7 available days</option><option value="28">Last 28 available days</option><option value="90">Last 90 available days</option><option value="all">All available history</option></select></label><label>Compare with<select value={days==='all'?'none':compare} disabled={days==='all'} onChange={e=>setCompare(e.target.value)}><option value="previous">Previous equal-length period</option><option value="year">Same dates last year</option><option value="none">No comparison</option></select></label><button className="button" onClick={()=>setAttempt(n=>n+1)} disabled={!data&&!error}>Retry / reload report</button></div>
    {days==='all'&&<p>Select 7, 28 or 90 days to compare periods.</p>}
    {!data&&!error&&<p role="status">Loading Bing performance…</p>}{error&&<p role="alert">{error}</p>}
    {data&&!period&&<p>Bing returned no daily traffic rows. No traffic totals can be established.</p>}
    {period&&<><p role="status"><strong>{period.start} – {period.end}</strong> · Data through {data.daily.at(-1).date}</p>
      {period.missing>0&&<p role="alert">{period.missing} days have no reported row. Values below are reported subtotals, not complete period totals.</p>}
      {comparison?<BingComparison comparison={comparison}/>:(<div className="organic-cards"><article className="card"><h3>Clicks</h3><strong>{number(period.clicks)}</strong></article><article className="card"><h3>Impressions</h3><strong>{number(period.impressions)}</strong></article><article className="card"><h3>CTR</h3><strong>{percent(period.ctr)}</strong></article></div>)}
      <h3>Daily Bing clicks</h3><div className="organic-table-scroll"><table><caption>Daily reported traffic · newest first</caption><thead><tr><th>Date</th><th>Clicks</th><th>Impressions</th><th>CTR</th></tr></thead><tbody>{period.daily.slice().reverse().map(row=><tr key={row.date}><th scope="row">{row.date}</th><td>{number(row.clicks)}</td><td>{number(row.impressions)}</td><td>{percent(row.ctr)}</td></tr>)}</tbody></table></div>
    </>}
    {data&&<><WeeklyTable title="Top queries" report={data.queries}/><WeeklyTable title="Top pages" report={data.pages}/><p>Available daily history: {data.daily[0]?.date||'Unavailable'} – {data.daily.at(-1)?.date||'Unavailable'}. Weekly reports update separately and contain only Bing’s returned top rows. Dates follow Bing’s API labels; no timezone conversion is applied. Traffic comparisons use daily rows; weekly query and page reports keep their separate dates.</p><p>Retrieved {new Date(data.fetchedAt).toLocaleString()} · Cached up to 15 minutes · <a href="https://www.bing.com/webmasters/searchperf?siteUrl=https%3A%2F%2Fmedicarefaq.com%2F" target="_blank" rel="noreferrer">Open Bing Webmaster Tools ↗</a></p></>}
  </CollapsibleSection>;
}
