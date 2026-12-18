import 'server-only';
import { gscJson } from './request.js';
import { normalizeSelection, resolvePeriod } from './dates.js';
import { compareRows, COMPARISON_LIMIT } from './comparison.js';
import { loadQueryEvidence } from '../growth-hunter/keywords.js';
import { loadGrowthEvidence } from '../growth-hunter/live.js';
import { pageFilters } from './page-filter.js';
import { createSign } from 'node:crypto';
import { SITE, TIMEZONE, shiftDate, metricRow } from './report.js';

const cache = new Map();
const pending = new Map();
let token;
async function accessToken() {
  if (token?.expires > Date.now()) return token.value;
  const credential = JSON.parse(process.env.GSC_SERVICE_ACCOUNT_JSON || '{}');
  if (credential.type !== 'service_account' || !credential.private_key || !credential.client_email) throw new Error('GSC configuration missing');
  const encode = value => Buffer.from(JSON.stringify(value)).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const unsigned = `${encode({ alg: 'RS256', typ: 'JWT' })}.${encode({ iss: credential.client_email, scope: 'https://www.googleapis.com/auth/webmasters.readonly', aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600 })}`;
  const signature = createSign('RSA-SHA256').update(unsigned).sign(credential.private_key, 'base64url');
  const response = await fetch('https://oauth2.googleapis.com/token', { method: 'POST', headers: { 'Content-Type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${signature}` }), signal: AbortSignal.timeout(20000), redirect: 'error', cache: 'no-store' });
  if (!response.ok) throw new Error('GSC authentication failed');
  const data = await response.json();
  if (!data.access_token) throw new Error('GSC authentication failed');
  token = { value: data.access_token, expires: Date.now() + 50 * 60000 };
  return token.value;
}
async function query(startDate, endDate, dimensions = [], rowLimit = 100, filters = [], startRow = 0, requestOptions = {timeouts:[25000]}) {
  let result;
  try { result = await gscJson(`https://www.googleapis.com/webmasters/v3/sites/${encodeURIComponent(SITE)}/searchAnalytics/query`, {
    method: 'POST', headers: { Authorization: `Bearer ${await accessToken()}`, 'Content-Type': 'application/json' },
    body: JSON.stringify({ startDate, endDate, dimensions, rowLimit, startRow, type: 'web', dataState: 'final', aggregationType: dimensions.includes('page') || filters.length ? 'byPage' : 'byProperty', ...(filters.length ? {dimensionFilterGroups:[{groupType:'and',filters}]} : {}) }),
    cache: 'no-store', redirect: 'error',
  }, requestOptions); } catch(error) { if(error.status === 401) token = null; throw error; }
  if (result.rows !== undefined && !Array.isArray(result.rows)) throw new Error('Invalid GSC response');
  return (result.rows || []).map(row => ({ ...metricRow(row), keys: row.keys || [] }));
}
async function load(days, today) {
  // Only interactive reports use the longer bounded request budget.
  const reportQuery = (start,end,dimensions=[],limit=100) => query(start,end,dimensions,limit,[],0,{});
  const available = await reportQuery(shiftDate(today, -14), today, ['date']);
  const end = available.map(row => row.keys[0]).filter(date => /^\d{4}-\d{2}-\d{2}$/.test(date)).sort().at(-1);
  if (!end) throw new Error('No recent finalized GSC data');
  const period = resolvePeriod(days, end, today);
  const [current, previous, currentDaily, previousDaily, queries, pages, priorQueries, priorPages] = await Promise.all([
    reportQuery(period.start, period.end), reportQuery(period.priorStart, period.priorEnd),
    reportQuery(period.start, period.end, ['date'], 1000), reportQuery(period.priorStart, period.priorEnd, ['date'], 1000),
    reportQuery(period.start, period.end, ['query'], COMPARISON_LIMIT), reportQuery(period.start, period.end, ['page'], COMPARISON_LIMIT),
    reportQuery(period.priorStart, period.priorEnd, ['query'], COMPARISON_LIMIT), reportQuery(period.priorStart, period.priorEnd, ['page'], COMPARISON_LIMIT),
  ]);
  const daily = [...new Map([...currentDaily,...previousDaily].map(row=>[row.keys[0],row])).values()];
  return { site: SITE, timezone: TIMEZONE, availableThrough: end, period, current: current[0] || metricRow(), previous: previous[0] || metricRow(), daily: daily.sort((a, b) => a.keys[0].localeCompare(b.keys[0])), queries: queries.slice(0,100), pages: pages.slice(0,100),
    comparisons: {queries: compareRows(queries,priorQueries), pages: compareRows(pages,priorPages)},
    coverage: {limit: COMPARISON_LIMIT,
      queries: {current: queries.length, previous: priorQueries.length},
      pages: {current: pages.length, previous: priorPages.length}},
    fetchedAt: new Date().toISOString() };
}
export async function searchPerformance(days, refresh = false) {
  const selection = normalizeSelection(days);
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: TIMEZONE, year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const key = `${today}:${JSON.stringify(selection)}`;
  if (!refresh && cache.get(key)?.expires > Date.now()) return cache.get(key).data;
  if (pending.has(key)) return pending.get(key);
  const task = load(selection, today).then(data => { if (cache.size > 6) cache.clear(); cache.set(key, { data, expires: Date.now() + 15 * 60000 }); return data; }).finally(() => pending.delete(key));
  pending.set(key, task);
  return task;
}

export async function searchPagePerformance(days, page) {
  const { period } = await searchPerformance(days);
  const filters = pageFilters(page);
  const [current, previous] = await Promise.all([
    query(period.start, period.end, [], 1, filters),
    query(period.priorStart, period.priorEnd, [], 1, filters),
  ]);
  return { page, period, timezone: TIMEZONE, current: current[0] || null, previous: previous[0] || null,
    coverage: 'Direct page-filtered Google web search totals within the configured URL-prefix property. Slash variants and query strings included. Null means Google returned no row, not confirmed zero. No daily or query breakdown.', fetchedAt: new Date().toISOString() };
}

export async function searchGrowthEvidence(days) { return loadGrowthEvidence(query, days); }

export async function searchGrowthQueries(target) { return loadQueryEvidence(query, target); }

// One bounded page per research step; the run persists pagination and the exact period.
export async function searchResearchEvidence(period,offset=0) {
  if(!period){
    const today=new Intl.DateTimeFormat('en-CA',{timeZone:TIMEZONE,year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date());
    const available=await query(shiftDate(today,-14),today,['date']);
    const end=available.map(r=>r.keys[0]).sort().at(-1);
    if(!end)throw Error('No finalized search data');
    period={start:shiftDate(end,-89),end};
  }
  const rows=await query(period.start,period.end,['query','page'],25000,[],offset);
  return {period,rows,site:SITE,timezone:TIMEZONE,fetchedAt:new Date().toISOString(),more:rows.length===25000};
}

export async function zipPageSearch(path,start,end){
  const filters=pageFilters(path);
  const [daily,terms]=await Promise.all([query(start,end,['date'],100,filters),query(start,end,['query'],500,filters)]);
  return {daily,terms};
}
