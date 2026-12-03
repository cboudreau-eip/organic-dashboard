import {useState} from 'react';
const number=value=>value==null?'Unavailable':value.toLocaleString();
const format=(value,key)=>key==='ctr'?(value==null?'Unavailable':(value*100).toFixed(2)+'%'):number(value);
function changeText(comparison,key){
 if(!comparison.complete)return 'Incomplete comparison';
 const value=comparison.changes[key];
 if(value==null)return comparison.previous[key]===0&&key!=='ctr'?'No percentage baseline (prior value is zero)':'Change unavailable';
 return `${value>0?'↑ +':value<0?'↓ ':''}${value.toFixed(2)}${key==='ctr'?' percentage points':'%'}${value===0?' · No change':''}`;
}
export default function BingComparison({comparison}) {
 const [showTable,setShowTable]=useState(false);
 if(!comparison)return null;
 const {current,previous,points,complete}=comparison;
 const max=Math.max(1,...points.flatMap(p=>[p.current??0,p.previous??0]));
 const x=i=>45+i*700/Math.max(1,points.length-1),y=value=>210-value/max*175;
 const path=key=>points.map((p,i)=>p[key]==null?'':`${i===0||points[i-1][key]==null?'M':'L'}${x(i)},${y(p[key])}`).join(' ');
 return <section className="bing-comparison" aria-label="Bing traffic comparison">
  <p><strong>Comparison period:</strong> {previous.start} – {previous.end}</p>
  {!complete&&<p role="status">Incomplete comparison: current period has {current.daily.length} of {current.expected} days; comparison period has {previous.daily.length} of {previous.expected} days. Changes are withheld; partial values are reported subtotals, not complete totals.</p>}
  {current.expected!==previous.expected&&<p>These calendar-date ranges contain different numbers of days because of leap year. Totals are not normalized per day.</p>}
  <div className="organic-cards">{['clicks','impressions','ctr'].map(key=><article className="card" key={key}><h3>{key==='ctr'?'CTR':key==='clicks'?'Clicks':'Impressions'}</h3><strong>{format(current[key],key)}</strong><p>Prior: {format(previous[key],key)}</p><p className="bing-change" data-direction={!complete?'unknown':comparison.changes[key]>0?'up':comparison.changes[key]<0?'down':'neutral'}>{changeText(comparison,key)}</p></article>)}</div>
  <h3>Bing clicks: current vs comparison</h3>
  <p><span className="bing-current-key">━━ Current</span> · <span className="bing-prior-key">┄┄ Comparison</span> · Aligned by day number, not weekday. Missing days appear as gaps.</p>
  <svg className="bing-trend" viewBox="0 0 780 245" role="img" aria-label="Daily Bing clicks for current and comparison periods. Exact values are available in the table below.">
   {[0,.5,1].map(t=><g key={t}><line x1="45" x2="745" y1={y(max*t)} y2={y(max*t)} stroke="#d5dfda"/><text x="40" y={y(max*t)+4} textAnchor="end" fontSize="11">{Math.round(max*t).toLocaleString()}</text></g>)}
   <path d={path('current')} fill="none" stroke="#176b52" strokeWidth="3"/><path d={path('previous')} fill="none" stroke="#7756a5" strokeWidth="2" strokeDasharray="6 4"/>
   {points.flatMap((p,i)=>['current','previous'].filter(k=>p[k]!=null).map(k=><circle key={k+i} cx={x(i)} cy={y(p[k])} r="2" fill={k==='current'?'#176b52':'#7756a5'}><title>{k==='current'?p.currentDate:p.previousDate}: {p[k]} clicks ({k})</title></circle>))}
   <text x="45" y="235" fontSize="12">Day 1</text><text x="745" y="235" textAnchor="end" fontSize="12">Day {points.length}</text>
  </svg>
  <button className="button" aria-expanded={showTable} onClick={()=>setShowTable(v=>!v)}>{showTable?'Hide':'Show'} comparison daily values</button>
  {showTable&&<div className="organic-table-scroll"><table><caption>Daily comparison values · Missing is not zero</caption><thead><tr><th>Current date</th><th>Current clicks</th><th>Comparison date</th><th>Comparison clicks</th></tr></thead><tbody>{points.map((p,i)=><tr key={i}><td>{p.currentDate||'Outside period'}</td><td>{p.current==null?'Missing':number(p.current)}</td><td>{p.previousDate||'Outside period'}</td><td>{p.previous==null?'Missing':number(p.previous)}</td></tr>)}</tbody></table></div>}
 </section>;
}
