import { validDate } from './growth-hunter/contracts.js';

export const groups = {
  priority:'Meeting priorities',
  supporting:'Other recommendations',
  excluded:'Left out of the meeting'
};
export const limits = {headline:1200,findings:12000,title:1200,decision:1200,action:2400,owner:160,measure:1200,slot:160,due:10};
export const maxItems = 30;

async function fingerprint(data) {
  const bytes = new TextEncoder().encode(JSON.stringify(data));
  const hash = await crypto.subtle.digest('SHA-256',bytes);
  return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
}

// Only store editable text. A changed page or query must never inherit the old item's evidence.
export async function prepareDraft({analysis,month,sections,snapshots,pages}) {
  const {summary,movements,drivers,actions}=analysis || {movements:[],drivers:[],actions:[]};
  const evidence = new Map();
  const items = await Promise.all(actions.map(async (item,i)=>{
    const id = item.id+'-'+await fingerprint(item);
    evidence.set(id,item);
    const {title,decision,action,owner,measure,slot}=item;
    return {id,title,decision,action,owner,measure,slot:slot || '',due:'',group:i<3?'priority':'supporting'};
  }));
  const sourceKey=await fingerprint([month,analysis,sections.map(s=>[s.id,s.coverage,s.rows]),snapshots,pages]);
  const draft={
    sourceKey,headline:summary || (movements.length?'Monthly results':'No reliable comparison yet'),
    findings:[...movements,...drivers.map(d=>d.headline+' '+d.text)].join('\n'),items
  };
  return {draft,evidence};
}

export function draftError(draft) {
  const exact=(obj,fields)=>obj && typeof obj==='object' && !Array.isArray(obj) &&
    Object.keys(obj).length===fields.length && fields.every(field=>Object.hasOwn(obj,field));
  const text=(obj,key)=>typeof obj[key]==='string' && obj[key].length<=limits[key] && !obj[key].includes('\0');
  if (!exact(draft,['sourceKey','headline','findings','items']) || typeof draft.sourceKey!=='string' ||
      !/^[a-f0-9]{64}$/.test(draft.sourceKey) || !Array.isArray(draft.items) || draft.items.length>maxItems)
    return 'Check the draft format and number of recommendations.';
  if (!text(draft,'headline') || !draft.headline.trim()) return 'Enter a meeting headline.';
  if (!text(draft,'findings')) return 'Shorten the findings to 12,000 characters.';
  const seen=new Set();
  const fields=['title','decision','action','owner','measure','slot','due'];
  for (const item of draft.items) {
    if (!exact(item,['id','group',...fields]) || typeof item.id!=='string' || !/^[a-z0-9-]{1,100}$/.test(item.id)
        || seen.has(item.id) || typeof item.group!=='string' || !Object.hasOwn(groups,item.group)
        || !fields.every(key=>text(item,key)) || (item.due && !validDate(item.due)))
      return 'Check the recommendation fields and dates.';
    if (!item.title.trim()) return 'Give each recommendation a title.';
    seen.add(item.id);
  }
  return '';
}

export function moveItem(items,id,step) {
  const next=[...items];
  const from=next.findIndex(item=>item.id===id);
  if (from<0 || ![1,-1].includes(step)) return items;
  for (let i=from+step;next[i];i+=step) {
    if (next[i].group===next[from].group) {
      [next[from],next[i]]=[next[i],next[from]];
      return next;
    }
  }
  return items;
}

// Use this projection for the meeting preview and future presentation output.
export function meetingOutline(draft) {
  return {
    headline:draft.headline,
    findings:draft.findings.split('\n').map(line=>line.trim()).filter(Boolean),
    priority:draft.items.filter(item=>item.group==='priority'),
    supporting:draft.items.filter(item=>item.group==='supporting')
  };
}
