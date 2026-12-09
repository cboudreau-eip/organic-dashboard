import ReportingDates from './ReportingDates';
import {useState} from 'react';
import {weeklyComparison,weeklyBaseline,filterWeeklyRows} from '../../lib/bing/weekly';
const number=n=>n==null?'Not reported':n.toLocaleString();
const percent=n=>n==null?'Unavailable':(n*100).toFixed(2)+'%';
const change=(n,suffix='')=>n==null?'Unavailable':`${n>0?'+':''}${Number(n.toFixed(2)).toLocaleString()}${suffix}`;
const labels={gaining:'Gaining clicks',losing:'Losing clicks',unchanged:'No click change','current-only':'Only in current top rows','prior-only':'Only in comparison top rows',unavailable:'Comparison unavailable'};
export default function BingWeeklyTable({title,report}) {
 const dates=[...new Set(report.rows.map(r=>r.date))].sort().reverse();
 const [chosen,setChosen]=useState(''),[mode,setMode]=useState('previous'),[custom,setCustom]=useState(''),[search,setSearch]=useState(''),[status,setStatus]=useState('all'),[sort,setSort]=useState('gains'),[page,setPage]=useState(0);
 const date=dates.includes(chosen)?chosen:dates[0];
 const earlier=dates.filter(d=>d<date);
 const baseline=date?(mode==='custom'?(earlier.includes(custom)?custom:earlier[0]):weeklyBaseline(date,mode)):null;
 const comparison=weeklyComparison(report.rows,date,baseline);
 const rows=filterWeeklyRows(comparison.rows,{search,status,sort});
 const currentPage=Math.min(page,Math.max(0,Math.ceil(rows.length/25)-1));
 const update=(setter,value)=>{setter(value);setPage(0);};
 return <details className="bing-weekly"><summary>{title}</summary>
  {report.error?<p role="alert">{report.error}</p>:!dates.length?<p>Bing returned no rows for this report. This does not establish zero traffic.</p>:<>
   <p>Compare Bing’s weekly top rows. Dates are Bing’s weekly report labels, separate from the daily traffic controls. A missing query or page is not zero traffic or proof that it gained or lost rankings.</p>
   <div className="bing-controls reporting-controls">
    <label>Reporting period · weekly report<select value={date} onChange={e=>update(setChosen,e.target.value)}>{dates.map(d=><option key={d}>{d}</option>)}</select></label>
    <label>Comparison period<select value={mode} onChange={e=>update(setMode,e.target.value)}><option value="previous">Previous week</option><option value="year">52 weeks earlier</option><option value="custom">Choose earlier report</option></select></label>
    {mode==='custom'&&<label>Comparison report<select value={baseline||''} disabled={!earlier.length} onChange={e=>update(setCustom,e.target.value)}>{!earlier.length&&<option value="">No earlier report</option>}{earlier.map(d=><option key={d}>{d}</option>)}</select></label>}
   </div>
   <ReportingDates source={'Bing · '+title} start={date} end={date} priorStart={baseline} priorEnd={baseline} comparison="No earlier report" timezone="Weekly report labels · not daily traffic dates" coverage={comparison.currentCount+' current rows · '+comparison.priorCount+' comparison rows'} note="Only returned top rows are covered. A missing row or report is not zero traffic."/>
   {mode==='year'&&<p>52 weeks earlier aligns the weekly reporting day; it is not an exact calendar-date year-over-year comparison.</p>}
   {!comparison.available&&<p role="status">Comparison unavailable: Bing returned no top rows for one of these report dates. Choose an earlier available report to compare. Missing reports are never substituted with another week.</p>}
   {comparison.available&&<p>{comparison.rows.filter(r=>r.status==='gaining').length} gaining · {comparison.rows.filter(r=>r.status==='losing').length} losing · {comparison.rows.filter(r=>r.status==='unchanged').length} unchanged · {comparison.rows.filter(r=>r.status.endsWith('-only')).length} present in only one report. Gains and losses describe clicks among matched top rows, not site-wide totals.</p>}
   <div className="bing-controls">
    <label>Search {title.toLowerCase()}<input type="search" value={search} onChange={e=>update(setSearch,e.target.value)}/></label>
    <label>Show rows<select value={status} onChange={e=>update(setStatus,e.target.value)}><option value="all">All rows</option>{Object.entries(labels).map(([key,label])=><option key={key} value={key}>{label}</option>)}</select></label>
    <label>Sort by<select value={sort} onChange={e=>update(setSort,e.target.value)}><option value="gains">Biggest click gains</option><option value="losses">Biggest click losses</option><option value="current">Current clicks</option></select></label>
   </div>
   <div className="organic-table-scroll"><table className="bing-weekly-comparison"><caption>{title} · {date} vs {baseline||'unavailable'}</caption><thead><tr><th>{title==='Top pages'?'Page':'Query'}</th><th>Current clicks</th><th>Prior clicks</th><th>Click change</th><th>Click change %</th><th>Finding</th></tr></thead><tbody>
    {rows.slice(currentPage*25,currentPage*25+25).map(row=><tr key={row.key}><th scope="row" className="bing-dimension">{row.key}<details className="bing-row-metrics"><summary>Impressions, CTR & position</summary><dl>
     <dt>Impressions (current / prior)</dt><dd>{number(row.current?.impressions)} / {number(row.prior?.impressions)} · Change: {change(row.impressions)}</dd>
     <dt>CTR (current / prior)</dt><dd>{percent(row.current?.ctr)} / {percent(row.prior?.ctr)} · Change: {change(row.ctr,' pp')}</dd>
     <dt>Average impression position (current / prior)</dt><dd>{row.current?.position?.toFixed(1)??'Unavailable'} / {row.prior?.position?.toFixed(1)??'Unavailable'} · Improvement: {change(row.position)} (positive means a lower, better position)</dd>
    </dl></details></th><td>{number(row.current?.clicks)}</td><td>{number(row.prior?.clicks)}</td><td>{change(row.clicks)}</td><td>{row.percent==null?(row.clicks!=null&&row.prior?.clicks===0?'No percentage baseline': 'Unavailable'):change(row.percent,'%')}</td><td><span className="bing-weekly-finding" data-status={row.status}>{labels[row.status]}</span></td></tr>)}
   </tbody></table></div>
   {!rows.length&&<p>No rows match these filters. Clear the search or choose All rows.</p>}
   <div className="bing-controls"><button className="button" disabled={currentPage===0} onClick={()=>setPage(currentPage-1)}>Previous rows</button><span>{rows.length} matching rows · Page {currentPage+1}</span><button className="button" disabled={(currentPage+1)*25>=rows.length} onClick={()=>setPage(currentPage+1)}>Next rows</button></div>
  </>}
 </details>;
}
