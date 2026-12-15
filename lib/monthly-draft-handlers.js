import { readBody,reply } from './growth-hunter/handlers.js';
import { reviewPeriods } from './monthly-review.js';
import { draftError } from './monthly-draft.js';

const columns='version,updated_at,draft';
const unavailable=()=>reply({error:'Meeting draft storage is unavailable. Please retry.'},503);
const failure=error=>[401,403,404].includes(error?.status)
  ?reply({error:'Check your dashboard access and try again.'},error.status):unavailable();

export function draftHandlers({access,origin,now=()=>new Date()}) {
  function closedMonth(month) {
    try {
      return typeof month==='string' && month>='2001-01' && reviewPeriods(month,now())[0].month===month;
    } catch { return false; }
  }
  return {
    async GET(request) {
      try {
        const {client,user,role}=await access('read');
        const month=new URL(request.url).searchParams.get('month');
        if (!closedMonth(month)) return reply({error:'Choose a completed month.'},400);
        if (role==='viewer') return reply({editable:false,saved:null});
        const {data,error}=await client.from('monthly_meeting_drafts').select(columns)
          .eq('user_id',user.id).eq('month',month).maybeSingle();
        if (error || (data && draftError(data.draft))) return unavailable();
        return reply({editable:true,saved:data});
      } catch (error) { return failure(error); }
    },
    async POST(request) {
      try {
        if (request.headers.get('origin')!==new URL(origin()).origin) return reply({error:'Invalid origin.'},403);
        const {client,user}=await access('run');
        let body;
        try { body=await readBody(request,500000); }
        catch (error) { return reply({error:'Check the draft format or size.'},error.status || 400); }
        const {month,version,draft}=body || {};
        if (!closedMonth(month) || !Number.isSafeInteger(version) || version<0 || version>2147483646)
          return reply({error:'Invalid month or draft version.'},400);
        const problem=draftError(draft);
        if (problem) return reply({error:problem},400);

        const table=client.from('monthly_meeting_drafts');
        const query=version===0?table.insert({month,draft}):
          table.update({draft}).eq('user_id',user.id).eq('month',month).eq('version',version);
        const {data,error}=await query.select(columns).maybeSingle();
        if (error?.code==='23505' || (!error && !data))
          return reply({error:'A newer draft exists. Copy any edits you need before loading the saved version.'},409);
        if (error) return unavailable();
        return reply({saved:data});
      } catch (error) { return failure(error); }
    }
  };
}
