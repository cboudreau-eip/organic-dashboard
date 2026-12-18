'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { signOut } from '../../app/auth/actions';
import { dashboardMarkup } from './markup';
import { initializeDashboard } from './runtime';
import OrganicDateControls from './OrganicDateControls';
import {normalizePeriod,periodParams} from '../../lib/posthog/period';
import OrganicOverview from './OrganicOverview';
import ZipOpportunities from './ZipOpportunities';
import MonthlyReview from './MonthlyReview';
import OverviewThird from './OverviewThird';
import './acquisition-design.css';
import OrganicConversions from './OrganicConversions';
import SearchPerformance from './SearchPerformance';
import BingPerformance from './BingPerformance';
import TrackedKeywords from './TrackedKeywords';
import DatoramaSnapshot from './DatoramaSnapshot';
import DatoramaPeriods from './DatoramaPeriods';
import CharlieLaunch from './CharlieLaunch';
import Walkthrough from './Walkthrough';
import GrowthHunter from '../growth-hunter/GrowthHunter';
import AiVisibility from './AiVisibility';
import ContentPlan from './ContentWorkspace';
import PaidSearchSource from './PaidSearchSource';
import DatoramaImport from './DatoramaImport';
import '../growth-hunter/growth-hunter.css';
import '../growth-hunter/growth-design.css';
import './ai-visibility-design.css';
import './content-plan-design.css';
import './data-sources-design.css';
import './layout-polish.css';

function BackToTop({ host }) {
  const [visible, setVisible] = useState(false);
  useEffect(() => {
    const update = () => setVisible(window.scrollY > 400);
    update();
    window.addEventListener('scroll', update, { passive: true });
    return () => window.removeEventListener('scroll', update);
  }, []);

  if (!visible) return null;
  function returnToTop() {
    host.current?.focus({ preventScroll: true });
    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    window.scrollTo({ top: 0, behavior: reduced ? 'instant' : 'smooth' });
  }

  return (
    <button type="button" className="dashboard-back-top" onClick={returnToTop}
      aria-label="Back to top" title="Back to top">
      <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
        strokeWidth="2.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M12 20V4m-7 7 7-7 7 7" />
      </svg>
      <span>Back to top</span>
    </button>
  );
}

// React owns this boundary; the preserved demo renderer owns its descendants.
export default function Dashboard({ owner = false, userEmail, userId, growthAllowed = false }) {
  const host = useRef(null);
  const [overviewActive,setOverviewActive]=useState(true);
  const [classicOverview,setClassicOverview]=useState(false);
  const navigateOverview=view=>host.current?.dispatchEvent(new CustomEvent('dashboard-navigate',{detail:view}));
  const [importOpen,setImportOpen]=useState(false),[datoramaRevision,setDatoramaRevision]=useState(0);
  const [launching, setLaunching] = useState(true);
  const finishLaunch = useCallback(() => setLaunching(false), []);
  const [accountHost, setAccountHost] = useState(null);
  const [analyticsHost, setAnalyticsHost] = useState(null);
  const [leadsHost, setLeadsHost] = useState(null);
  const [searchHost, setSearchHost] = useState(null);
  const [searchData,setSearchData] = useState({status:'loading',result:null});
  const [days, setDays] = useState(7);
  const [growthHost, setGrowthHost] = useState(null);
  const [growthActive, setGrowthActive] = useState(false);
  const [aiHost,setAiHost] = useState(null);
  const [zipHost,setZipHost]=useState(null),[zipActive,setZipActive]=useState(false);
  const [monthlyHost,setMonthlyHost]=useState(null);
  const [planHost,setPlanHost]=useState(null);
  const [paidHost,setPaidHost]=useState(null),[sourcesActive,setSourcesActive]=useState(false);
  const [planActive,setPlanActive]=useState(false);
  const [aiActive,setAiActive] = useState(false);
  useEffect(() => {
    const root = host.current;
    root.innerHTML = dashboardMarkup;
    setAccountHost(root.querySelector('#account-controls'));
    setAnalyticsHost(root.querySelector('#organic-live-host'));
    setLeadsHost(root.querySelector('#organic-leads-host'));
    setSearchHost(root.querySelector('#gsc-live-host'));
    if (growthAllowed) {
      if(owner){
        const zip=document.createElement('div');
        zip.id='zip-opportunities-host';
        zip.hidden=true;
        root.querySelector('#app').before(zip);
        setZipHost(zip);
      }
      const node = document.createElement('div'); node.id = 'growth-hunter-host'; node.hidden = true;
      root.querySelector('#app').before(node); setGrowthHost(node);
      const aiNode=document.createElement('div');aiNode.id='ai-visibility-host';aiNode.hidden=true;
      root.querySelector('#app').before(aiNode);setAiHost(aiNode);
      const monthlyNode=document.createElement('div');
      monthlyNode.id='monthly-review-host';
      monthlyNode.hidden=true;
      root.querySelector('#app').before(monthlyNode);
      setMonthlyHost(monthlyNode);
      const planNode=document.createElement('div');planNode.id='content-plan-host';planNode.hidden=true;root.querySelector('#app').before(planNode);setPlanHost(planNode);
      const paidNode=document.createElement('div');paidNode.id='paid-search-host';paidNode.hidden=true;root.querySelector('#app').after(paidNode);setPaidHost(paidNode);
    } else setGrowthHost(null);
    const zipVisibility=e=>setZipActive(e.detail);
    root.addEventListener('zip-visibility',zipVisibility);
    const visibility = event => setGrowthActive(event.detail);
    root.addEventListener('growth-visibility', visibility);
    const aiVisibility=event=>setAiActive(event.detail);root.addEventListener('ai-visibility',aiVisibility);
    const sourcesVisibility=event=>setSourcesActive(event.detail);root.addEventListener('sources-visibility',sourcesVisibility);
    const planVisibility=event=>setPlanActive(event.detail);root.addEventListener('plan-visibility',planVisibility);
    const openImport=()=>setImportOpen(true);root.addEventListener('datorama-import-request',openImport);
    const overviewVisibility=event=>setOverviewActive(event.detail);root.addEventListener('overview-visibility',overviewVisibility);
    const dispose = initializeDashboard(root, userId, { growthAllowed, owner });
    return () => { root.removeEventListener('zip-visibility',zipVisibility); root.removeEventListener('overview-visibility',overviewVisibility); root.removeEventListener('datorama-import-request',openImport); root.removeEventListener('sources-visibility',sourcesVisibility); root.removeEventListener('plan-visibility',planVisibility); root.removeEventListener('growth-visibility', visibility);root.removeEventListener('ai-visibility',aiVisibility); dispose(); root.replaceChildren(); };
  }, [userId, growthAllowed, owner]);
  return <>{owner&&growthAllowed&&zipHost&&createPortal(<ZipOpportunities active={zipActive}/>,zipHost)}{importOpen&&<DatoramaImport onClose={()=>setImportOpen(false)} onImported={()=>{setDatoramaRevision(v=>v+1);host.current.dispatchEvent(new CustomEvent('datorama-imported'));}}/>}{paidHost && createPortal(<PaidSearchSource active={sourcesActive}/>,paidHost)}{growthAllowed && monthlyHost && createPortal(<MonthlyReview/>,monthlyHost)}{planHost && createPortal(<ContentPlan active={planActive}/>,planHost)}{aiHost && createPortal(<AiVisibility active={aiActive} />,aiHost)}{growthHost && createPortal(<GrowthHunter active={growthActive} />, growthHost)}{launching && <CharlieLaunch onComplete={finishLaunch} />}<div className={`dashboard-page${!classicOverview ? " overview-redesigned" : ""}`} ref={host} tabIndex={-1} inert={launching} aria-hidden={launching || undefined}>
    <p role="status">Loading dashboard…</p>
    <noscript>Enable JavaScript to explore the interactive dashboard.</noscript>
  </div>{searchHost && createPortal(<div className="acquisition-design"><header className="acquisition-title"><span>ACQUISITION · MEDICAREFAQ.COM</span><h1>Organic Search Performance</h1><p>Explore Google visibility, Bing traffic, and tracked keyword rankings.</p></header><nav className="acquisition-sources" aria-label="Acquisition reports"><a href="#acquisition-google"><span>G</span><div><strong>Google</strong><small>Search Console · Search performance & comparisons</small></div><b aria-hidden="true">↓</b></a><a href="#acquisition-bing"><span>B</span><div><strong>Bing</strong><small>Webmaster Tools · Traffic, queries & pages</small></div><b aria-hidden="true">↓</b></a>{growthAllowed&&<a href="#acquisition-semrush"><span>S</span><div><strong>Semrush</strong><small>Saved snapshots · Rankings & opportunities</small></div><b aria-hidden="true">↓</b></a>}</nav><p className="acquisition-date-note">Each source keeps its own dates and comparison controls. Search clicks, website visits, and tracked rankings are different measures.</p><div id="acquisition-google"><SearchPerformance onData={setSearchData} /></div><div id="acquisition-bing"><BingPerformance /></div>{growthAllowed && <div id="acquisition-semrush"><TrackedKeywords searchData={searchData} /></div>}</div>, searchHost)}{!launching&&!classicOverview&&<div className="dashboard-overview-surface" hidden={!overviewActive}><OverviewThird live growthAllowed={growthAllowed} onNavigate={navigateOverview} onClassic={()=>setClassicOverview(true)}/></div>}{analyticsHost && classicOverview && createPortal(<><button className="button" onClick={()=>setClassicOverview(false)}>Return to new Overview</button><OrganicOverview days={days} setDays={setDays} /></>, analyticsHost)}{leadsHost && createPortal(<section className="organic-live leads-design"><header className="acquisition-title"><span>LEADS & FUNNEL · MEDICAREFAQ.COM</span><h1>Organic Leads & Conversion</h1><p>Follow leads into opportunities and policies, and explore the website quote journey.</p></header><nav className="acquisition-sources" aria-label="Leads and funnel reports"><a href="#leads-imported"><span>D</span><div><strong>Leads & policies</strong><small>Datorama · Imported results & comparisons</small></div><b aria-hidden="true">↓</b></a><a href="#leads-cohorts"><span>C</span><div><strong>Lead cohorts</strong><small>Monthly cohorts · Four-month follow-up</small></div><b aria-hidden="true">↓</b></a><a href="#leads-journey"><span>Q</span><div><strong>Quote journey</strong><small>PostHog · Starts, completions & drop-off</small></div><b aria-hidden="true">↓</b></a></nav><p className="acquisition-date-note">Datorama results stay with the lead-created month. Website conversion events are tracked separately and are not confirmed policies.</p><div id="leads-imported"><DatoramaPeriods key={datoramaRevision} /></div><details className="organic-definitions"><summary>Archived July–September 2026 landing-page report</summary><DatoramaSnapshot /></details><div id="leads-journey" className="leads-journey-panel"><div className="organic-heading"><span className="organic-badge">POSTHOG · ORGANIC SEARCH</span><OrganicDateControls key={periodParams(days)} selection={normalizePeriod(days)} onApply={setDays} /></div><OrganicConversions key={periodParams(days)} days={days} detailed /></div></section>, leadsHost)}{accountHost && createPortal(<>{owner&&<a className="button" href="/admin">Manage users</a>}<Walkthrough key={userId} allowed={growthAllowed}/><form action={signOut} className="account-form"><span className="account-email" title={userEmail}>{userEmail}</span><button type="submit" className="button">Sign out</button></form></>, accountHost)}
    {!launching && <BackToTop host={host} />}
  </>;
}
