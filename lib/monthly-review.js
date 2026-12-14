import { reportingPeriod } from './posthog/period.js';
import { quoteJourney } from './posthog/quote-journey.js';
import { bingRange } from './bing/report.js';
import { validDate, dayCount } from './gsc/dates.js';
import { REPORT_ID, WORKSPACE_ID, citationTotal } from './otterly/report.js';

export function reviewPeriods(month, now = new Date()) {
  const selection = {mode:'month', month};
  const current = reportingPeriod({...selection, compare:'previous'}, now);
  const year = reportingPeriod({...selection, compare:'year'}, now);
  const range = (start, end) => ({start, end, month:start.slice(0,7), days:dayCount(start,end)});
  return [range(current.start,current.end), range(current.priorStart,current.priorEnd),
    range(year.priorStart,year.priorEnd)];
}

const searchMetrics = [['clicks','Clicks'], ['impressions','Impressions'], ['ctr','Click-through rate','rate']];
export const sources = {
  traffic: {name:'Organic traffic', scope:'PostHog · Eastern time · Organic Search, CDN tracking',
    metrics:[['sessions','Sessions'],['visitors','Unique visitors'],['views','Page views']]},
  google: {name:'Google Search Console', scope:'Web search · Pacific time · finalized days',
    metrics:[...searchMetrics,['position','Average position','position']]},
  bing: {name:'Bing Webmaster Tools', scope:'Search traffic · Bing reporting dates', metrics:searchMetrics},
  conversion: {name:'On-site conversions', scope:'PostHog · Eastern time · eligible organic sessions. Completions follow a quote start in the same session.',
    metrics:[['sessions','Eligible sessions'],['contactSessions','Contact submissions'],['rate','Contact conversion','rate'],
      ['quoteStarts','Quote starts'],['completedFunnel','Completed journeys'],['completionRate','Quote completion','rate']]},
  leads: {name:'Leads and policies', scope:'Datorama · MedicareFAQ SEO · lead creation month. Opportunities are Salesforce records. Outcomes can change as leads mature.',
    metrics:[['eipLeads','EIP leads'],['opportunities','Salesforce opportunities'],['grossMS','Gross Supplement policies'],
      ['grossMA','Gross Advantage policies'],['approvedMS','Approved Supplement policies'],['approvedMA','Approved Advantage policies']]}
};

const missing = note => ({value:null, status:'missing', note});
const measured = (value, note) => Number.isFinite(value) && value>=0 ?
  {value, status:'reported', note} : missing('No reported value');
const rate = (ratio, note) => ratio == null ? missing('Rate unavailable') : measured(ratio*100, note);
const inside = (date, range) => validDate(date) && date>=range.start && date<=range.end;

function dailyCoverage(dates, range) {
  const days = new Set(dates.filter(date=>inside(date,range)));
  return {complete:days.size===range.days, note:days.size+' of '+range.days+' days'};
}

function dailyMetric(sample, coverage) {
  if (coverage.complete || sample.value===null) return sample;
  return {...sample, status:'partial', note:coverage.note};
}

// Keep missing daily cells distinct from explicit zeroes, even within a complete export.
function leadMetric(data, range, key) {
  const month = data.months?.find(row=>row.month===range.month);
  if (!month) return missing('Outside imported history');
  const metric = month.metrics.find(m=>m.key===key);
  if (!metric || !metric.reportedDays) return missing('No reported days');
  const through = validDate(data.leadDataThrough) && data.leadDataThrough>=range.end;
  const complete = through && !month.partial && month.start===range.start && month.end===range.end &&
    metric.reportedDays===range.days && metric.missingDays===0;
  const note = metric.reportedDays+' of '+range.days+' days'+(!through?' · leads through '+(data.leadDataThrough || 'unknown'):'');
  return dailyMetric(measured(metric.total,note), {complete,note});
}

function matches(report, current, prior) {
  const p = report?.period;
  return p?.start===current.start && p.end===current.end && p.priorStart===prior.start && p.priorEnd===prior.end;
}

function readMetric(id, data, periods, index, key) {
  const range = periods[index];
  if (!data) return missing('Report unavailable');
  if (id==='leads') return leadMetric(data,range,key);
  if (id==='bing') {
    const totals = bingRange(data.daily,range.start,range.end);
    const coverage = dailyCoverage(totals.daily.map(r=>r.date),range);
    return dailyMetric(key==='ctr'?rate(totals.ctr,coverage.note):measured(totals[key],coverage.note),coverage);
  }

  if (id==='traffic' || id==='conversion') {
    const report = data[index];
    if (report?.start!==range.start || report?.end!==range.end) return missing('Period unavailable');
    if (id==='traffic') {
      const value = key==='sessions'?report.engagement?.sessions:report.traffic?.[key];
      const active = report.trend?.filter(day=>day.views>0).length;
      if (active===0 || report.traffic?.views===0) return missing('No recorded traffic · verify coverage');
      const note = active==null?'Daily check unavailable':active+' of '+range.days+' days with views';
      return dailyMetric(measured(value,note),{complete:active===range.days,note});
    }
    const totals = report.conversion?.totals;
    if (!totals?.sessions) return missing('No eligible sessions reported');
    if (key==='completionRate' && totals.quoteStarts===0) return missing('No quote starts');
    const value = key==='completionRate'?quoteJourney(totals).completionRate:totals[key];
    const days = report.conversion.daily;
    const coverage = dailyCoverage(days.filter(d=>d.sessions>0).map(d=>d.date),range);
    const sample = dailyMetric(measured(value,coverage.note),coverage);
    // Flag prolonged silence while visits continue. This is a prompt to check instrumentation.
    const lastContact = days.filter(d=>d.contactSessions>0).at(-1)?.date;
    if (sample.value!==null && ['contactSessions','rate','completedFunnel','completionRate'].includes(key) &&
      days.filter(d=>d.sessions>0 && (!lastContact || d.date>lastContact)).length>=7)
      return {...sample,status:'check',note:lastContact?'Last submitting cohort '+lastContact+' · verify tracking':'No contact events · verify tracking'};
    return sample;
  }

  // Either search comparison can supply the current month, never a different baseline.
  const candidates = index ? [index] : [1,2];
  const report = candidates.map(i=>data[i-1]).find((r,j)=>matches(r,periods[0],periods[candidates[j]]));
  if (!report) return missing('Period unavailable');
  const totals = report[index?'previous':'current'];
  const coverage = dailyCoverage(report.daily.map(row=>row.keys[0]),range);
  if (!validDate(report.availableThrough) || report.availableThrough<range.end) return missing('Not finalized');
  return dailyMetric(key==='ctr'?rate(totals.ctr,coverage.note):measured(totals[key],coverage.note),coverage);
}

export function comparison(current, prior, unit) {
  if (current.status!=='reported'||prior.status!=='reported') return null;
  if (unit==='count' && prior.value===0) return null;
  const difference = current.value-prior.value;
  return {value:unit==='count'?difference/prior.value*100:difference,
    suffix:unit==='rate'?' pp':unit==='position'?' places':'%',
    direction:Math.sign(unit==='position'?-difference:difference)};
}

export function measureSource(id, data, periods) {
  const {name,scope,metrics} = sources[id];
  const rows = metrics.map(([key,label,unit='count'])=>{
    const values = periods.map((_,i)=>readMetric(id,data,periods,i,key));
    return {key,label,unit,values,changes:values.slice(1).map(prior=>comparison(values[0],prior,unit))};
  });
  const coverage = periods.map((_,i)=>{
    const states = rows.map(row=>row.values[i].status);
    if (states.every(state=>state==='reported')) return 'Reported';
    if (states.every(state=>state==='missing')) return 'Unavailable';
    return states.includes('check')?'Check tracking':'Partial';
  });
  const asOf = id==='leads'?data?.exportedAt:id==='bing'?data?.fetchedAt:data?.find(Boolean)?.fetchedAt;
  return {id,name,scope,rows,coverage,asOf};
}

export function summarizeSnapshot(id, payload, range) {
  if (!payload) return null;
  if (id==='semrush') {
    const {domain,end,rows,scope,campaignId} = payload;
    if (domain!=='medicarefaq.com'||!inside(end,range)||!rows?.length||!scope) return null;
    const ranked = rows.filter(row=>row.position>=1 && row.position<=100);
    return {start:end,end,scope:[scope.engine,scope.device,scope.location,'Campaign '+campaignId].join(' · '),
      metrics:{'Tracked keywords':rows.length,'Top 10':ranked.filter(row=>row.position<=10).length,'Top 100':ranked.length}};
  }
  const {domain,reportId,workspaceId,period,summary,pages} = payload;
  if (domain!=='medicarefaq.com'||reportId!==REPORT_ID||workspaceId!==WORKSPACE_ID||
    !inside(period?.end,range)||!validDate(period.start)||dayCount(period.start,period.end)!==30) return null;
  return {...period,scope:'US · 30-day report',metrics:{'Monitored prompts':summary.totalPrompts,
    'Brand mentions':summary.mentions,'MedicareFAQ citations':Array.isArray(pages)?citationTotal(pages):null}};
}
