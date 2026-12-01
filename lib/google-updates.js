export const GOOGLE_STATUS_URL = 'https://status.search.google.com/products/rGHU1u87FJnkP6W2GwMi/history';
const day = value => value ? new Intl.DateTimeFormat('en-CA', {timeZone:'America/Los_Angeles',year:'numeric',month:'2-digit',day:'2-digit'}).format(new Date(value)) : null;
export function normalizeGoogleUpdates(incidents) {
  if (!Array.isArray(incidents)) throw new Error('Invalid Google feed');
  return incidents.filter(item => (item.service_name === 'Ranking' || item.affected_products?.some(p=>p.title==='Ranking')) && /update/i.test(item.external_desc || '')).map(item => {
    const messages = [...(item.updates || []), ...(item.most_recent_update ? [item.most_recent_update] : [])];
    const announcement = messages.filter(m=>/preannounc|scheduled to be released|will (?:begin|start|roll out)/i.test(m.text||'')).sort((a,b)=>new Date(a.when)-new Date(b.when))[0];
    const released = messages.filter(m=>/\breleased\b|\b(?:rollout|roll.out) (?:has )?(?:began|started)\b/i.test(m.text||'') && !/scheduled to be released|will be released/i.test(m.text||'')).sort((a,b)=>new Date(a.when)-new Date(b.when))[0];
    const end = day(item.end);
    const start = announcement && !released && !end ? null : day(released?.when || item.begin);
    return {id:item.id,name:item.external_desc,status:end?'Completed':start?'Rolling out':'Announced',announced:day(announcement?.when || item.begin),start,end,url:`https://status.search.google.com/incidents/${encodeURIComponent(item.id)}`};
  }).sort((a,b)=>(b.start||b.announced).localeCompare(a.start||a.announced));
}
export function relevantUpdates(updates, start, end) {
  if (!start || !end) return [];
  start=start.slice(0,10); end=end.slice(0,10);
  return updates.filter(u=>u.start ? u.start<=end && (!u.end || u.end>=start) : u.announced>=start && u.announced<=end);
}
export function updateMarkers(updates, dates) {
  const valid=dates.filter(Boolean);
  if (!valid.length) return [];
  return relevantUpdates(updates,valid[0],valid.at(-1)).map(u=>{
    const indices=dates.flatMap((date,i)=>date && (u.start ? date>=u.start && (!u.end || date<=u.end) : date===u.announced) ? [i] : []);
    return {...u,first:indices[0],last:indices.at(-1),completion:dates.indexOf(u.end)};
  }).filter(u=>u.first!==undefined);
}
