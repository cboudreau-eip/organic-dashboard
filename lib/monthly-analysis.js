import { intents } from './semrush/opportunities.js';
import { promptOpportunities } from './otterly/report.js';

const count = n=>n.toLocaleString('en-US');
const monthName = p=>new Date(p.start+'T12:00Z').toLocaleDateString('en-US',{month:'short',year:'numeric',timeZone:'UTC'});
const direction = n=>n>0?'up':n<0?'down':'flat';
const changeText = n=>n===0?'unchanged':direction(n)+' '+(Math.abs(n)<0.05?'<0.1':Math.abs(n).toFixed(1))+'%';
const ready = cell=>cell?.status==='reported' && Number.isFinite(cell.value);
const value = row=>ready(row?.values[0])?row.values[0].value:null;
const array = rows=>Array.isArray(rows)?rows:[];
const byDemand = (a,b)=>b.impressions-a.impressions || a.key.localeCompare(b.key);
const commercial = /\b(compare|comparison|vs|versus|best|costs?|prices?|rates?|quotes?|premiums?|reviews?|switch|buy|apply|enroll)\b/i;
const explicit = /\b(?:quote|quotes|buy|apply|enroll)\b/i;
const product = /\b(medigap|medicare (?:advantage|supplement(?:al)?|part [cd]|plans?)|part [cd] plans?|plan [a-n]|dental insurance|prescription drug plans?)\b/i;
const service = /\b(customer service|phone number|log ?in|provider directory|grocer(?:y|ies)|food allowance|flex card)\b/i;
const longTail = text=>text.trim().split(/\s+/).length>=5;

function pageLink(raw) {
  try {
    const url=new URL(raw,'https://www.medicarefaq.com/');
    if (!/^https?:$/.test(url.protocol) || !['medicarefaq.com','www.medicarefaq.com'].includes(url.hostname) ||
        url.username || url.password || url.port || !/^\/(?!\/)|^https?:\/\//i.test(raw)) return null;
    return 'https://www.medicarefaq.com'+url.pathname;
  } catch { return null; }
}

// Retain the best candidate, not a copy of the entire keyword or prompt export.
export function candidateFor(id,payload) {
  if (id==='semrush') {
    const matches=array(payload.rows).filter(row=>typeof row?.keyword==='string' && row.keyword.trim() &&
      !service.test(row.keyword) && row.position===null && row.volume>0 && Number.isFinite(row.volume) && Number.isFinite(row.difficulty) &&
      row.difficulty>=0 && row.difficulty<=30 && intents(row.intents).some(i=>['commercial','transactional'].includes(i)));
    const best=matches.sort((a,b)=>b.volume-a.volume || a.difficulty-b.difficulty || a.keyword.localeCompare(b.keyword))[0];
    return best?{keyword:best.keyword,difficulty:best.difficulty,volume:best.volume,intent:intents(best.intents).join(', ')}:null;
  }
  const prompts=array(payload.prompts).filter(p=>typeof p?.prompt==='string' && p.prompt.trim() && p.domainMentions===0 &&
    p.mentions===0 && Array.isArray(p.competitors) && p.competitors.every(c=>Number.isSafeInteger(c?.mentions)&&c.mentions>=0));
  return promptOpportunities(prompts).map(p=>({prompt:p.prompt,competitors:p.competitors.reduce((n,c)=>n+c.mentions,0)}));
}

function movement(row,label,periods) {
  const n=value(row);
  if (n===null) return null;
  const comparisons=row.changes.map((change,i)=>change && ready(row.values[i+1])?
    changeText(change.value)+' vs '+monthName(periods[i+1]):null).filter(Boolean);
  if (!comparisons.length) return null;
  const daily=row.changes[0] && periods[0].days!==periods[1].days &&
    (n/periods[0].days-row.values[1].value/periods[1].days)*row.changes[0].direction<=0 && n!==row.values[1].value;
  return label+' '+comparisons.join(' and ')+' ('+count(n)+').'+(daily?' The daily average moved differently because the months differ in length.':'');
}

// Separate the change in exposure from the click-through rate at the new volume.
// This arithmetic explains the total, not the reason visibility or CTR changed.
function searchFinding(source,row) {
  const clicks=row('clicks'), impressions=row('impressions'), position=row('position');
  if (!clicks?.changes[0] || !impressions?.changes[0] || !value(impressions)) return null;
  const [now,before]=clicks.values.map(c=>c.value);
  const [views,priorViews]=impressions.values.map(c=>c.value);
  const net=now-before;
  const exposure=Math.round((views-priorViews)*before/priorViews);
  const ctr=net-exposure;
  const effect=n=>n===0?'no change in clicks':count(Math.abs(n))+(n<0?' fewer':' more')+' clicks';
  const rank=position?.changes[0]?' Average position moved from '+position.values[1].value.toFixed(1)+' to '+value(position).toFixed(1)+' (lower is better).':'';
  const main=Math.abs(exposure)>Math.abs(ctr)?'impressions':Math.abs(exposure)<Math.abs(ctr)?'click-through rate':'both factors';
  const headline=source+' · '+effect(net);
  const text='At the previous click-through rate, the change in impressions accounts for about '+
    effect(exposure)+'. The rate change accounts for '+effect(ctr)+'.'+rank;
  return {source,net,exposure,ctr,headline,main,text};
}

function googleEvidence(report,google,clicks) {
  const [month,prior]=report.periods;
  const p=google?.period;
  const matched=p?.start===month.start && p.end===month.end;
  const comparable=matched && p.priorStart===prior.start && p.priorEnd===prior.end && clicks?.changes[0];
  const pages=[];
  if (comparable) {
    for (const r of array(google.comparisons?.pages)) {
      const href=pageLink(r?.key);
      if (!href || !Number.isFinite(r.current?.clicks) || !Number.isFinite(r.previous?.clicks)) continue;
      const delta=r.current.clicks-r.previous.clicks;
      if (delta) pages.push({href,path:new URL(href).pathname,delta,current:r.current.clicks,prior:r.previous.clicks});
    }
  }
  pages.sort((a,b)=>a.delta-b.delta || a.href.localeCompare(b.href));
  const losses=pages.filter(r=>r.delta<0).slice(0,3);
  const gains=pages.filter(r=>r.delta>0).reverse().slice(0,3);
  const terms=matched && value(clicks)!==null ? array(google.comparisons?.queries)
    .filter(r=>typeof r?.key==='string' && r.current?.position>10 && r.current.position<=20 &&
      Number.isFinite(r.current.impressions) && r.current.impressions>0 && commercial.test(r.key) && product.test(r.key) && !service.test(r.key))
    .map(r=>({key:r.key,impressions:r.current.impressions,position:r.current.position})): [];
  // Prefer specific buying questions and direct applications, then use observed demand.
  const tier=r=>Number(longTail(r.key))+Number(explicit.test(r.key));
  terms.sort((a,b)=>tier(b)-tier(a)||byDemand(a,b));
  return {losses,gains,term:terms[0]||null};
}

function measurementActions(report,get,actions) {
  const contacts=get('conversion','contactSessions')?.values[0];
  const blocked=report.sections.filter(s=>s.coverage[0]==='Unavailable');
  if (blocked.length) actions.push({
    id:'availability',area:'Data coverage',title:'Restore missing monthly reports',
    evidence:blocked.map(s=>s.name).join(', ')+' unavailable for '+monthName(report.periods[0])+'.',
    action:'Check access and reporting dates in Data sources. Rerun the month before comparing affected metrics.',
    decision:'Who will verify each missing source, and by when?',owner:'Charlie',measure:'Each source returns the requested dates or has a documented limitation.'
  });
  if (contacts?.status==='check') actions.push({
    id:'tracking',area:'CRO and measurement',title:'Verify contact tracking before judging conversion',
    evidence:'PostHog · '+count(contacts.value)+' contact submissions. '+contacts.note+'.',
    action:'Trace a test quote through the final contact step. Check the cross-domain event and reconcile the affected dates against CRM submissions.',
    decision:'Who can verify the contact event with Tonya and confirm the affected dates?',owner:'Charlie and Tonya',
    measure:'A test submission appears once in PostHog and the CRM. Recheck the missing days before reporting completion rates.'
  });
  const leads=report.sections.find(s=>s.id==='leads');
  if (leads?.coverage[0]==='Partial') {
    const gaps=[...new Set(leads.rows.filter(r=>!ready(r.values[0])).map(r=>
      (r.key==='eipLeads'?'EIP leads':r.key==='opportunities'?'Opportunities':'Policies')+' · '+r.values[0].note.split(' · ')[0]))];
    actions.push({id:'leads',area:'Business outcomes',title:'Reconcile incomplete lead and policy records',
      evidence:'Datorama · '+gaps.join(' / ')+'.',
      action:'Ask Ben to compare the daily MedicareFAQ SEO export with Salesforce by lead creation date. Confirm which blank days represent missing records before reimporting.',
      decision:'When can we get a corrected export and verify the cohort?',owner:'Ben and Charlie',
      measure:'All '+report.periods[0].days+' days are accounted for on each metric, including confirmed zeros.'});
  }
}

function businessActions(report,get,actions) {
  const completion=get('conversion','completionRate');
  if (completion?.changes[0]?.value<0) {
    const page=array(report.pages).filter(p=>p?.quoteStarts>=20 && Number.isFinite(p.completedFunnel) &&
      p.completedFunnel>=0 && p.completedFunnel<=p.quoteStarts && pageLink(p.page))
      .sort((a,b)=>(b.quoteStarts-b.completedFunnel)-(a.quoteStarts-a.completedFunnel))[0];
    actions.push({id:'completion',area:'CRO',title:'Investigate the quote completion decline',
      evidence:'PostHog · Completion moved from '+completion.values[1].value.toFixed(2)+'% to '+value(completion).toFixed(2)+'%.'+
        (page?' This landing page had '+page.completedFunnel+' completions from '+page.quoteStarts+' starts.':''),
      href:page?pageLink(page.page):null,action:'Check drop-off by device and step with Tonya before proposing a test in the CRO process.',
      decision:'Which step merits a closer look in the next CRO review?',owner:'Tonya and Charlie',measure:'Same-session completions per quote start, with tracking verified.'});
  }
  const leads=get('leads','eipLeads'),opps=get('leads','opportunities');
  if (opps?.changes[0]?.value<0 && leads?.changes[0]) actions.push({
    id:'opportunities',area:'Business outcomes',title:'Check how quickly leads become opportunities',
    evidence:'Datorama · EIP leads '+changeText(leads.changes[0].value)+' and Salesforce opportunities '+changeText(opps.changes[0].value)+' versus the previous month.',
    action:'Compare both lead cohorts at the same age. Check sales follow-up timing before changing acquisition priorities.',
    decision:'When will both cohorts have comparable follow-up?',owner:'Ben and Charlie',measure:'Opportunity counts at the same number of days after lead creation.'});
}

function searchActions(report,get,evidence,actions) {
  const loss=evidence.losses[0], gain=evidence.gains[0];
  const clicks=get('google','clicks');
  if (loss) actions.push({
    id:'page',area:'Content recovery',title:'Review '+loss.path+' (−'+count(-loss.delta)+' Google clicks)',
    href:loss.href,evidence:'Search Console · '+count(loss.prior)+' → '+count(loss.current)+' clicks, a loss of '+count(-loss.delta)+' among matched pages.',
    action:'Filter Search Console to this URL. Compare the losing queries with last year, inspect indexing and canonical status, then check the title and answer against current search intent.',
    decision:'Should we prioritize a refresh or investigate a technical issue first?',owner:'Charlie',
    measure:'Clicks, impressions and CTR for this URL over the next 28 finalized days versus the preceding 28.'});
  else if (clicks?.changes[0]?.value<0) actions.push({
    id:'search',area:'Search visibility',title:'Locate the source of the Google click decline',
    evidence:'Search Console · Clicks '+changeText(clicks.changes[0].value)+'. No matched declining page was available.',
    action:'Compare pages and queries in Acquisition. Check indexing and canonical URLs for affected pages before proposing edits.',
    decision:'Who will investigate affected page groups?',owner:'Charlie',measure:'A verified list of affected URLs with click and impression changes.'});
  if (evidence.term) {
    const {key,position,impressions}=evidence.term;
    actions.push({id:'query',area:'Content opportunity',title:'Improve visibility for “'+key+'”',
      evidence:'Search Console · '+count(impressions)+' impressions at average position '+position.toFixed(1)+'. Buying intent is inferred from the wording.',
      action:'Filter this query by page in Search Console. Check whether the ranking page answers the buying question and review relevant internal links before editing.',
      decision:'Which existing page should own this search term?',owner:'Charlie',measure:'Query clicks, CTR and average position in the next full month.'});
  }
  const bing=get('bing','clicks');
  if (bing?.changes[0]?.value<0) actions.push({
    id:'bing',area:'Search visibility',title:'Identify which Bing searches lost clicks',
    evidence:'Bing Webmaster Tools · Clicks '+changeText(bing.changes[0].value)+' versus the previous month.',
    action:'Check losing Bing keywords and pages in Acquisition. Separate lower demand from a CTR decline before changing titles.',
    decision:'Does Bing need a separate page investigation?',owner:'Charlie',measure:'Bing clicks and CTR on matched pages next month.'});
  if (gain) actions.push({id:'protect',area:'Protect gains',title:'Protect the strongest Google page gain',href:gain.href,
    evidence:'Search Console · '+count(gain.prior)+' → '+count(gain.current)+' clicks on this matched page.',
    action:'Check winning queries and recent edits before scheduling any rewrite. Record what should remain intact.',
    decision:'Should this page be protected from broad edits next month?',owner:'Charlie',measure:'Google clicks and position for the winning queries after any edits.'});
}

function snapshotActions(report,actions,loss) {
  const [sem,ot]=report.snapshots.map(s=>s.results[0]);
  if (sem?.candidate) {
    const {keyword,volume,difficulty,intent}=sem.candidate;
    actions.push({id:'keyword',area:'Keyword research',title:'Validate “'+keyword+'”',
      evidence:'Semrush · '+sem.end+' · '+sem.scope+'. '+intent+' intent, difficulty '+difficulty+'/100, estimated monthly volume '+count(volume)+'. No top-100 position was reported.',
      action:'Check the latest rankings for this device and search the site and Content Plan for overlap. Consider a new page only if no existing page matches the intent.',
      decision:'Should we refresh an existing page or research a new one?',owner:'Charlie',
      measure:'Confirm current ranking and target URL, then track clicks for that query.'});
  }
  const gaps=array(ot?.candidate);
  if (gaps.length) {
    // An exact acronym in both places is a topic clue, never a query-to-URL attribution.
    const related=loss && gaps.find(g=>g.prompt.match(/\b[A-Z]{4,}\b/g)?.some(word=>
      loss.path.toLowerCase().split(/[^a-z0-9]+/).includes(word.toLowerCase())));
    const {prompt,competitors}=related || gaps[0];
    const page=related && actions.find(a=>a.id==='page');
    if (page) page.context='Otterly also found a related question without a citation in the '+ot.start+' – '+ot.end+' report. Verify the topic match before updating the page.';
    actions.push({id:'citation',area:'AI visibility',title:'Investigate an uncited answer',
      evidence:'Otterly · '+ot.start+' – '+ot.end+' · “'+prompt+'” had zero MedicareFAQ mentions and citations, with '+competitors+' competitor mentions.',
      href:related?loss.href:null,
      action:'Inspect the cited sources in Otterly. '+(related?'This page shares a topic with the prompt. Verify the match and check its answer against primary sources.':'Find the closest MedicareFAQ page and check whether it gives a direct, current answer supported by primary sources.'),
      decision:'Which answer should we improve and monitor?',owner:'Charlie',measure:'Mentions and citations for this same prompt in the next non-overlapping 30-day window.'});
  }
}

export function analyzeMonth(report,google) {
  const get=(id,key)=>report.sections.find(s=>s.id===id)?.rows.find(r=>r.key===key);
  const movements=[
    ['traffic','sessions','Organic sessions'],['google','clicks','Google clicks'],['bing','clicks','Bing clicks'],
    ['conversion','quoteStarts','Quote starts'],['leads','eipLeads','EIP leads'],['leads','opportunities','Salesforce opportunities']
  ].map(([id,key,label])=>movement(get(id,key),label,report.periods)).filter(Boolean);
  const drivers=[['google','Google'],['bing','Bing']].map(([id,name])=>searchFinding(name,key=>get(id,key))).filter(Boolean);
  const pages=googleEvidence(report,google,get('google','clicks'));
  const actions=[];
  measurementActions(report,get,actions);
  businessActions(report,get,actions);
  searchActions(report,get,pages,actions);
  snapshotActions(report,actions,pages.losses[0]);
  // Presentation order follows urgency. Discussion slots follow the team's 60-minute agenda.
  const agenda=[
    ['0–5 min · Blockers',['availability']],
    ['5–20 min · Organic performance',['leads','opportunities','bing']],
    ['20–35 min · Content and growth',['page','keyword','query','protect']],
    ['35–45 min · Technical SEO and AEO',['search','citation']],
    ['45–55 min · CRO and delivery',['completion','tracking']]
  ];
  for (const action of actions) action.slot=agenda.find(([,ids])=>ids.includes(action.id))?.[0];
  const order=['availability','tracking','leads','page','search','opportunities','completion','keyword','citation','query','bing','protect'];
  actions.sort((a,b)=>order.indexOf(a.id)-order.indexOf(b.id));
  const headline=drivers.filter(d=>d.net!==0).sort((a,b)=>Math.abs(b.net)-Math.abs(a.net))[0];
  const summary=headline?headline.source+' clicks '+(headline.net<0?'fell':'rose')+' by '+count(Math.abs(headline.net))+
    ' versus '+monthName(report.periods[1])+'. '+(headline.main==='both factors'?'Impressions and click-through rate contributed equally.':
      'Most of the difference is explained by '+(headline.main==='impressions'?'the change in impressions.':'the change in click-through rate.')):null;
  return {summary,movements,drivers,pages,actions};
}
