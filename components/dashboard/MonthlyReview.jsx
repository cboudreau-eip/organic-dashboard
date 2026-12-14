'use client';

import { useEffect, useRef, useState } from 'react';
import { loadReview } from '../../lib/monthly-loader';
import { shiftDate } from '../../lib/gsc/report';
import { shiftMonths } from '../../lib/gsc/dates';
import { completeThrough } from '../../lib/posthog/period';
import s from './MonthlyReview.module.css';

const number = value=>value.toLocaleString('en-US');
const title = period=>new Date(period.start+'T12:00:00Z').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
const format = (value,unit)=>value==null?'—':unit==='rate'?value.toFixed(2)+'%':unit==='position'?value.toFixed(1):number(value);

function Cell({sample,unit,change,current}) {
  const {value,status,note}=sample;
  const reason = status==='partial'?'Partial · '+note:note;
  return <td>
    <strong>{format(value,unit)}</strong>
    {status!=='reported' && <small className={s.warning}>{reason}</small>}
    {change && <small className={change.direction>0?s.gain:change.direction<0?s.loss:''}>
      {change.value>0?'+':''}{change.value.toFixed(unit==='rate'?2:1)}{change.suffix}
    </small>}
    {current?.status==='reported' && status==='reported' && !change && value===0 && <small>Zero baseline</small>}
  </td>;
}

function Scorecard({section,periods}) {
  const {name,scope,coverage,rows,asOf}=section;
  return <section className={s.card}>
    <h3>{name}</h3>
    <p>{scope}{asOf && ' · '+(section.id==='leads'?'Exported ':'Retrieved ')+new Date(asOf).toLocaleDateString('en-US')}</p>
    <div className={s.scroll} tabIndex={0} role="region" aria-label={name}>
      <table>
        <thead><tr><th scope="col">Metric</th>{periods.map((period,i)=><th key={period.month} scope="col">
          {title(period)}<small className={coverage[i]==='Reported'?s.gain:s.warning}>{coverage[i]}</small>
        </th>)}</tr></thead>
        <tbody>{rows.map(row=><tr key={row.key}>
          <th scope="row">{row.label}{row.unit==='position' && <small>Lower is better</small>}</th>
          {row.values.map((sample,i)=><Cell key={i} sample={sample} unit={row.unit}
            current={i?row.values[0]:null} change={row.changes[i-1]}/>)}
        </tr>)}</tbody>
      </table>
    </div>
  </section>;
}

function Evidence({report}) {
  return <section className={s.card}>
    <h3>Rankings and AI visibility</h3>
    <p>Latest saved report ending in each month. Dates and campaign settings can differ, so these figures are shown separately.</p>
    {report.snapshots.map(({name,results})=><div key={name}>
      <h4>{name}</h4>
      <div className={s.grid}>{results.map(({start,end,scope,metrics,issue},i)=><article key={i}>
        <strong>{title(report.periods[i])}</strong>
        {issue?<small className={s.warning}>{issue}</small>:<>
          <small>{start===end?'As of '+end:start+' – '+end} · {scope}</small>
          {end<report.periods[i].end && <small className={s.warning}>Ends before month close</small>}
          {Object.entries(metrics).map(([label,value])=><div className={s.stat} key={label}>
            {label}<strong>{Number.isFinite(value)?number(value):'Unavailable'}</strong>
          </div>)}
        </>}
      </article>)}</div>
    </div>)}
  </section>;
}

function Findings({report}) {
  const {periods,sections,pages,snapshots}=report;
  const issues=sections.filter(section=>section.coverage[0]!=='Reported');
  const funnel=sections.find(section=>section.id==='conversion');
  const caution=funnel.coverage[0]!=='Reported';
  const missingBaselines=periods.slice(1).map((period,i)=>({
    period,missing:sections.filter(section=>section.coverage[i+1]==='Unavailable').map(section=>section.name)
  })).filter(item=>item.missing.length);
  const snapshotIssues=snapshots.filter(({results})=>results[0].issue || results[0].end<periods[0].end ||
    Object.values(results[0].metrics).some(value=>!Number.isFinite(value)));
  return <>
    <section className={s.card} aria-label="Coverage checks">
      <h3>Coverage for {title(periods[0])}</h3>
      <p>{sections.length-issues.length} of {sections.length} monthly reports have all requested metrics. Snapshot dates are checked separately.</p>
      {issues.map(({id,name,rows})=><div className={s.issue} key={id}><strong>{name}</strong> · {
        [...new Set(rows.map(row=>row.values[0]).filter(c=>c.status!=='reported').map(c=>c.note))].join(' / ')
      }. {id==='leads'?'Check the daily export before using subtotals.':id==='conversion'?'Check the contact step in PostHog.':'Check the source and run again.'}</div>)}
      {snapshotIssues.map(({name,results})=><div className={s.issue} key={name}><strong>{name}</strong> · {
        results[0].issue || (results[0].end<periods[0].end?'Latest saved data ends '+results[0].end+'.':'Some metrics are missing.')
      }</div>)}
      {missingBaselines.map(({period,missing})=><p key={period.month}>
        <strong>No {title(period)} baseline</strong> · {missing.join(', ')}
      </p>)}
      <details><summary>Comparison dates and coverage</summary>
        <div className={s.grid}>{periods.map((period,i)=><article key={period.month}>
          <strong>{['Reporting month','Previous month','Previous year'][i]}</strong>
          <small>{period.start} – {period.end} · {period.days} days</small>
          {sections.map(section=><div className={s.stat} key={section.id}>{section.name}
            <b className={section.coverage[i]==='Reported'?s.gain:s.warning}>{section.coverage[i]}</b></div>)}
        </article>)}</div>
      </details>
      <details><summary>Other meeting inputs still needed</summary>
        <p>When sessions continue for seven or more active days after the last contact submission cohort, the review flags tracking and withholds changes. This signal alone cannot establish a tracking failure.</p>
        <p>Confirm revenue, first-year policy value and four-month persistency with Ben. Approved goals, technical audits, CRO test results and team commitments require separate input.</p>
      </details>
    </section>
    <div className={s.intro}><h3>Monthly performance</h3>
      <p>Changes compare {title(periods[0])} with each earlier month. Counts use full months, rates use percentage points (pp). Incomplete or flagged figures have no change calculation.</p>
    </div>
    <div className={s.panels}>{sections.map(section=><Scorecard key={section.id} section={section} periods={periods}/>)}</div>
    <details className={s.card}>
      <summary>Landing page conversion · {title(periods[0])}</summary>
      <p>Top 10 landing pages by eligible sessions. The conversion report includes cross-domain steps and uses a different session definition from organic traffic.</p>
      {caution && <p className={s.warning}>Check funnel coverage before interpreting page results.</p>}
      {pages?.length?<div className={s.scroll} role="region" aria-label="Landing page results" tabIndex={0}><table>
        <thead><tr><th>Landing page</th><th>Sessions</th><th>Starts</th><th>Submissions</th><th>Contact rate</th></tr></thead>
        <tbody>{pages.map((p,i)=><tr key={i}><th scope="row">{p.page}</th><td>{number(p.sessions)}</td>
          <td>{number(p.quoteStarts)}</td><td>{number(p.contactSessions)}</td><td>{format(p.rate,'rate')}</td></tr>)}</tbody>
      </table></div>:<p>Page data unavailable for this month.</p>}
    </details>
    <Evidence report={report}/>
  </>;
}

export default function MonthlyReview() {
  const latest=shiftMonths(shiftDate(completeThrough(),1),-1).slice(0,7);
  const [month,setMonth]=useState(latest);
  const [report,setReport]=useState(null);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const active=useRef(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  async function run(event) {
    event.preventDefault();
    if (active.current) return;
    const controller=new AbortController();
    active.current=controller;
    setReport(null);
    setError('');
    setProgress('Checking data sources…');
    try {
      const result=await loadReview(month,{signal:controller.signal,onProgress:(done,total)=>{
        if (!controller.signal.aborted) setProgress(done+' of '+total+' sources checked…');
      }});
      setReport(result);
    } catch {
      if (!controller.signal.aborted) setError('Unable to load this review. Check the month and retry.');
    } finally {
      active.current=null;
      setProgress('');
    }
  }
  return <div className={s.review}>
    <div className={s.header}>
      <div><span>MEDICAREFAQ.COM</span><h2>Monthly growth review</h2>
        <p>Compare organic performance with the previous month and the same month last year.</p>
      </div>
      <form onSubmit={run}>
        <label>Reporting month<input type="month" required max={latest} min="2001-01" value={month}
          disabled={!!progress} onChange={e=>{setMonth(e.target.value);setReport(null);setError('');}}/></label>
        <button type="submit" disabled={!!progress}>{report?'Run again':'Run review'}</button>
      </form>
    </div>
    {progress && <div className={s.card} role="status">{progress}</div>}
    {error && <p role="alert">{error}</p>}
    {report && <Findings report={report}/>}
    {!progress && !report && <div className={s.card}><h3>Check coverage before the meeting</h3>
      <p>Run the review to check PostHog, Google Search Console, Bing, Datorama, Semrush and Otterly. This reads existing reports without changing imports or saved work.</p>
    </div>}
  </div>;
}
