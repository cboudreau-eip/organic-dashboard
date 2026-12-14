import { explicitOverviewQueries, parseOverview } from './overview.js';
import { detailQueries, parseTrend } from './details.js';
import { engagementQuery, parseEngagement } from './engagement.js';
import { sessionRows, metrics, counts, CONVERSION_KEYS } from './conversions.js';
import { validDate } from '../gsc/dates.js';

// The inner query produces one row per eligible session across the entire month.
// Group only after ordering the funnel steps, so midnight cannot split a journey.
export function monthlyConversions(response, period) {
  const dates = new Set();
  const totals = CONVERSION_KEYS.map(()=>0);
  const daily = response.results.map(([date,...values])=>{
    if (!validDate(date) || date<period.start || date>period.end || dates.has(date)) throw Error('Invalid cohort day');
    dates.add(date);
    const row = counts(values);
    values.forEach((n,i)=>{ totals[i]+=n; });
    return {date,...row};
  });
  return {daily, totals:counts(totals)};
}

export async function posthogMonth(period, run, includePages = false) {
  const {start,end} = period;
  const sessions = sessionRows(start,end);
  const hog = prefix => ({kind:'HogQLQuery',query:prefix});
  const queries = {
    traffic:[explicitOverviewQueries(period)[0], r=>Object.fromEntries(
      parseOverview({results:r.results.map(row=>({...row,previous:null}))}).filter(m=>m.format==='count').map(m=>[m.key,m.value]))],
    trend:[detailQueries(period)[0], r=>parseTrend(r,start,end)],
    engagement:[engagementQuery(start,end), parseEngagement],
    conversion:[hog("SELECT formatDateTime(first_view, '%Y-%m-%d', 'America/New_York') AS cohort_day, "+metrics+
      ' FROM ('+sessions+') GROUP BY cohort_day ORDER BY cohort_day LIMIT 32'), r=>monthlyConversions(r,period)]
  };
  if (includePages) queries.pages = [hog('SELECT landing, '+metrics+' FROM ('+sessions+
    ') GROUP BY landing ORDER BY sessions DESC, landing ASC LIMIT 10'), r=>r.results.map(([path,...values])=>({
      page:typeof path==='string' && path.startsWith('/')?path.split(/[?#]/)[0]:'Unknown landing page',...counts(values)
    }))];
  const entries = await Promise.all(Object.entries(queries).map(async ([key,[query,parse]])=>{
    try {
      const response = await run(query);
      if (response.error || response.query_status?.complete===false || !Array.isArray(response.results)) throw Error('Incomplete report');
      return [key,parse(response)];
    } catch { return [key,null]; }
  }));
  return {start,end,...Object.fromEntries(entries),fetchedAt:new Date().toISOString()};
}
