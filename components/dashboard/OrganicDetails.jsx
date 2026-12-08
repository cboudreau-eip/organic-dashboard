'use client';
import MetricHelp from './MetricHelp';
import {metricTrend} from '../../lib/metric-trend';
import {GoogleUpdateMarkers,GoogleUpdateLegend} from './GoogleUpdates';
import {METRIC_HELP} from '../../lib/metric-definitions';
import {formatReportDate,periodParams,alignedDays} from '../../lib/posthog/period';
import CollapsibleSection from './CollapsibleSection';
import { useEffect, useState } from 'react';
const number = n => n.toLocaleString('en-US');
export default function OrganicDetails({ days, refresh, googleUpdates, compact=false }) {
  const requestKey=periodParams(days);
  const trendId=compact?'overview-main-trend':'organic-trend-title',pagesId=compact?'overview-main-pages':'organic-pages-title';
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    setResult(null); setError('');
    (async () => {
      try {
        const response = await fetch(`/api/analytics/details?${requestKey}`, { signal: controller.signal, cache: 'no-store' });
        const data = await response.json();
        if (!response.ok) throw new Error(data.error || 'Traffic details could not be loaded.');
        if (!controller.signal.aborted) setResult(data);
      } catch (e) { if (!controller.signal.aborted) setError(e.message); }
    })();
    return () => controller.abort();
  }, [requestKey, refresh, retry]);
  if (error) return <div className="organic-error" role="alert">{error} <button className="button" onClick={() => setRetry(retry + 1)}>Retry traffic details</button></div>;
  if (!result) return <p role="status">Loading organic traffic trend and landing pages…</p>;
  const aligned=alignedDays(result.current,result.previous);
  const fit=metricTrend(result.current.map(r=>r.views));
  const max = Math.max(1, fit?.start??0, fit?.end??0, ...result.current.map(r => r.views), ...result.previous.map(r => r.views));
  const x = i => 52 + i / Math.max(1, aligned.length - 1) * 688;
  const y = v => 200 - v / max * 170;
  const points = rows => rows.map((r, i) => `${x(i)},${y(r.views)}`).join(' ');
  return <div className="organic-details">
    <p className="organic-detail-note">{formatReportDate(result.period.start)} to {formatReportDate(result.period.end)} vs {formatReportDate(result.period.priorStart)} to {formatReportDate(result.period.priorEnd)} · {result.timezone}</p>
    <CollapsibleSection className="card organic-trend" aria-labelledby={trendId} title="Organic traffic trend" level={3} header={<h3 id={trendId}>Organic traffic trend</h3>}>
      <p>{result.period.granularity==='hour'?'Hourly page views · 24 consecutive one-hour intervals, aligned with the preceding 24 hours':'Daily page views · Selected dates vs comparison dates, aligned by day number, not weekday'}</p>
      <div className="organic-legend"><span>━━ Current period</span><span>┄┄ Comparison period</span>{fit&&<span style={{color:"#7050a0"}}>┄┄ Overall trend · current period</span>}</div>
      <svg viewBox="0 0 770 240" role="img" aria-label="Organic page views for the current and comparison periods. Exact values are in the daily data table below.">
        {result.period.granularity!=='hour'&&<GoogleUpdateMarkers feed={googleUpdates} dates={result.current.map(row=>row.date.slice(0,10))} x={x} top={30} bottom={200}/>}
        {[0, .5, 1].map(t => <g key={t}><line x1="52" x2="740" y1={y(max * t)} y2={y(max * t)} stroke="#dce6dc"/><text x="44" y={y(max * t) + 4} textAnchor="end" fontSize="11" fill="#53675b">{number(Math.round(max * t))}</text></g>)}
        <polyline points={points(result.previous)} fill="none" stroke="#936e41" strokeWidth="2" strokeDasharray="6 5"/>
        {result.previous.length===1&&<circle cx={x(0)} cy={y(result.previous[0].views)} r="5" fill="#936e41"/>}
        <polyline points={points(result.current)} fill="none" stroke="#168263" strokeWidth="3"/>
        {fit&&<line x1={x(fit.first)} x2={x(fit.last)} y1={y(Math.max(0,fit.start))} y2={y(Math.max(0,fit.end))} stroke="#7050a0" strokeWidth="2.5" strokeDasharray="9 5"><title>Current-period linear trend; not a forecast</title></line>}
        {result.current.map((row, i) => <circle key={row.date} cx={x(i)} cy={y(row.views)} r="3" fill="#168263"><title>{formatReportDate(row.date)}: {number(row.views)} page views; {result.previous[i] ? formatReportDate(result.previous[i].date)+': '+number(result.previous[i].views) : 'No matching comparison day'}</title></circle>)}
        {[...new Set([0, Math.floor((aligned.length - 1) / 2), aligned.length - 1])].map(i => <text key={i} x={x(i)} y="226" textAnchor="middle" fontSize="11" fill="#53675b">{result.period.granularity==='hour'?'Hour':'Day'} {i+1}</text>)}
      </svg>
      {result.period.granularity==='hour'?<p className="google-update-note">Google update dates are daily; markers are omitted from this hourly chart. See Google update context above.</p>:<GoogleUpdateLegend/>}
      {fit&&<p className="organic-detail-note">The purple dashed line summarizes the overall direction across the selected intervals (linear fit), not a forecast.</p>}
      <details><summary>View exact values</summary><div className="organic-table-scroll"><table><thead><tr><th scope="col">Date</th><th scope="col">Page views<MetricHelp label="Page views" definition={METRIC_HELP.views} /></th><th scope="col">Prior date</th><th scope="col">Prior page views<MetricHelp label="Prior page views" definition={METRIC_HELP.views} /></th></tr></thead><tbody>{aligned.map(row => <tr key={row.day}><td>{row.current?formatReportDate(row.current.date):'No matching interval'}</td><td>{row.current?number(row.current.views):'N/A'}</td><td>{row.previous?formatReportDate(row.previous.date):'No matching interval'}</td><td>{row.previous?number(row.previous.views):'N/A'}</td></tr>)}</tbody></table></div></details>
    </CollapsibleSection>
    <CollapsibleSection defaultExpanded={!compact} className="card organic-landing" aria-labelledby={pagesId} title="Top organic landing pages" level={3} header={<h3 id={pagesId}>Top organic landing pages</h3>}><p>Up to 100 by visitors · First page of the session</p>
      {result.pages.length ? <div className="organic-table-scroll"><table><thead><tr><th scope="col">Landing page<MetricHelp label="Landing page" definition={METRIC_HELP.landing} /></th><th scope="col">Visitors<MetricHelp label="Visitors" definition={METRIC_HELP.visitors} /></th></tr></thead><tbody>{result.pages.map((row, i) => <tr key={`${row.page}:${i}`}><td>{row.page.replace(/^www\.medicarefaq\.com/, '')}</td><td>{number(row.visitors)}</td></tr>)}</tbody></table></div> : <p>No organic landing pages in this period.</p>}
      <p className="organic-detail-note">Visitors can enter through different pages in separate sessions, so row counts should not be added to obtain total visitors.</p>
    </CollapsibleSection>
    <p className="organic-detail-note">Same organic search and website filters as the cards · {result.timezone} · Retrieved {new Date(result.fetchedAt).toLocaleString()}. Page views are grouped by event time; sessions spanning midnight can affect reconciliation with the overview.</p>
  </div>;
}
