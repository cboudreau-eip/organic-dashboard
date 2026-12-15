'use client';

import { useEffect, useRef, useState } from 'react';
import { loadReview } from '../../lib/monthly-loader';
import { shiftDate } from '../../lib/gsc/report';
import { shiftMonths } from '../../lib/gsc/dates';
import { completeThrough } from '../../lib/posthog/period';
import { metricHeaders, moverHeaders, timingNote } from '../../lib/monthly-updates';
import MeetingDraft from './MeetingDraft';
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

function Priority({item,rank}) {
  return <details className={s.priority}>
    <summary>
      <span className={s.rank}>{rank}</span>
      <span><span className={s.area}>{item.area}</span>
        <strong>{item.title}</strong>
        <span className={s.question}>{item.decision}</span>
      </span>
    </summary>
    <div className={s.reason}>
      <div><b>Evidence</b><p>{item.evidence}</p>{item.context && <p>{item.context}</p>}
        {item.href && <a href={item.href} target="_blank" rel="noopener noreferrer">{item.href} ↗</a>}
      </div>
      <div><b>Recommended action</b><p>{item.action}</p></div>
      <div><b>Discuss during the meeting</b><p>{item.slot} · Proposed lead — {item.owner}</p></div>
      <div><b>How to check</b><p>{item.measure}</p></div>
    </div>
  </details>;
}

function Analysis({report}) {
  const {analysis,periods}=report;
  if (!analysis) return <p role="status">Analysis unavailable. Review the source reports below.</p>;
  const {movements,drivers,pages,actions,summary}=analysis;
  const changes=[...pages.losses,...pages.gains];
  const extra=actions.slice(3);
  return <section className={s.briefing} aria-label="Monthly briefing">
    <div className={s.readout}>
      <span className={s.area}>Performance · {title(periods[0])}</span>
      <h3>{summary || (movements.length?'Monthly results':'No reliable comparison yet')}</h3>
      {movements.length>0?<ul>{movements.map(text=><li key={text}>{text}</li>)}</ul>:
        <p>Check coverage below before drawing conclusions about performance.</p>}
      {drivers.length>0 && <details>
        <summary>What changed in search</summary>
        {drivers.map(d=><div key={d.source} className={s.driver}><b>{d.headline}</b><p>{d.text}</p></div>)}
        <small>Compared with {title(periods[1])}. These calculations separate visibility from click-through rate. Seasonality, search updates and site changes need separate investigation.</small>
      </details>}
      {changes.length>0 && <details>
        <summary>Google pages gaining or losing clicks</summary>
        <small>Largest changes among pages returned for both months. Missing rows are excluded.</small>
        {changes.map(p=><div className={s.pageMove} key={p.href}>
          <a href={p.href} target="_blank" rel="noopener noreferrer">{p.path}</a>
          <span>{number(p.prior)} → {number(p.current)}</span>
          <b className={p.delta>0?s.gain:s.loss}>{p.delta>0?'+':''}{number(p.delta)}</b>
        </div>)}
      </details>}
    </div>
    <div className={s.decisions}>
      <h3>Meeting priorities</h3>
      <p>Open a decision for the evidence, proposed lead and success measure.</p>
      {actions.slice(0,3).map((item,i)=><Priority key={item.id} rank={i+1} item={item}/>)}
      {!actions.length && <p>No action met the evidence checks for this month.</p>}
      {extra.length>0 && <details className={s.more}>
        <summary>Other recommendations ({extra.length})</summary>
        {extra.map((item,i)=><Priority key={item.id} rank={i+4} item={item}/>)}
      </details>}
      {actions.length>0 && <small>55–60 min · Confirm owners, deadlines and success measures for the decisions you make.</small>}
      <details className={s.more}>
        <summary>How priorities are selected</summary>
        <p>Rules put missing data and tracking checks first, then page losses, business outcomes and growth opportunities. The first three are suggested discussion items. No work is assigned automatically.</p>
        <p>Google page changes require both months. We look for plan-related buying language with average positions greater than 10 and up to 20, favoring longer searches and explicit purchase intent. Semrush candidates require commercial or transactional intent, difficulty of 30 or less, positive search volume and no reported top-100 position. Higher volume ranks first.</p>
        <p>Otterly prompts require competitor mentions and zero MedicareFAQ mentions and citations. A shared acronym with the largest declining page takes priority, then competitor mentions. Any suggested page match needs confirmation.</p>
      </details>
    </div>
  </section>;
}

function ChangeTable({headers,rows,label}) {
  if (!rows.length) return <p>No matched changes available.</p>;
  return <div className={s.scroll} tabIndex={0} role="region" aria-label={label}>
    <table><thead><tr>{headers.map(h=><th key={h} scope="col">{h}</th>)}</tr></thead>
      <tbody>{rows.map(({cells,href,delta},index)=><tr key={index}>
        <th scope="row">{href?<a href={href} target="_blank" rel="noreferrer">{cells[0]}</a>:cells[0]}</th>
        {cells.slice(1).map((v,i)=><td key={i} className={i===cells.length-2 && delta?(delta>0?s.gain:s.loss):''}>{v}</td>)}
      </tr>)}</tbody>
    </table>
  </div>;
}

function GoogleAnalysis({updates}) {
  return <section className={s.card+' '+s.updates} aria-label="Google algorithm updates">
    <h3>Google algorithm updates</h3>
    {updates.message && <p>{updates.message}</p>}
    {updates.events.length>0 && <p>{timingNote} Rollout comparisons may extend outside the reporting month.</p>}
    {updates.events.map(event=><article key={event.id}>
      <h4><a href={event.url} target="_blank" rel="noreferrer">{event.name} ↗</a></h4>
      <p>{event.timeline} · {event.message}</p>
      {!!event.rows.length && <>
        <strong className={s.updateSummary}>{event.summary}</strong>
        <ChangeTable headers={metricHeaders} rows={event.rows.map(cells=>({cells}))} label={event.name+' performance'}/>
        <small>Click changes use the preceding equal-length baseline. Lower average position is better.</small>
        {event.phases.filter(p=>!p.error).map(p=><details key={p.key}>
          <summary>{p.label} rollout · Pages and search terms gaining or losing clicks</summary>
          <p>{p.note}</p>
          {['pages','queries'].map(k=><div key={k}>
            <h4>{k==='pages'?'Pages':'Search terms'}</h4>
            <ChangeTable headers={[moverHeaders[0],'Before',p.label,'Change']} rows={p[k]} label={p.label+' '+k}/>
          </div>)}
        </details>)}
        <details><summary>Suggested recovery actions · {event.basis.toLowerCase()} vs. before</summary>
          {event.actions.map(([label,body])=><p key={label}><strong>{label}</strong> · {body}</p>)}
        </details>
      </>}
    </article>)}
    <small>Updated on each review and included in PowerPoint separately from your saved meeting text.</small>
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
  const [locked,setLocked]=useState(false);
  const [progress,setProgress]=useState('');
  const [error,setError]=useState('');
  const active=useRef(null);
  useEffect(()=>()=>active.current?.abort(),[]);
  async function run(event) {
    event.preventDefault();
    if (active.current || locked) return;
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
          disabled={!!progress || locked} onChange={e=>{setMonth(e.target.value);setReport(null);setError('');}}/></label>
        <button type="submit" disabled={!!progress || locked}>{report?'Run again':'Run review'}</button>
      </form>
    </div>
    {progress && <div className={s.card} role="status">{progress}</div>}
    {error && <p role="alert">{error}</p>}
    {report && <><MeetingDraft report={report} onLock={setLocked}/><div className={s.area}>Automated review · Original figures and recommendations</div><Analysis report={report}/><GoogleAnalysis updates={report.updates}/><Findings report={report}/></>}
    {!progress && !report && <div className={s.card}><h3>Check coverage before the meeting</h3>
      <p>Run the review to check PostHog, Google Search Console, Bing, Datorama, Semrush and Otterly. This reads existing reports without changing imports or saved work.</p>
    </div>}
  </div>;
}
