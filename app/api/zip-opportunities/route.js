import 'server-only';
import {serverAuth} from '../../../lib/auth/server';
import {dashboardUser,isOwner} from '../../../lib/auth/access';
import {authorizeGrowth,growthEnabled} from '../../../lib/growth-hunter/access';
import {reply,errorReply} from '../../../lib/growth-hunter/handlers';
import {joinEvidence,opportunities,windowDates,zipQuery} from '../../../lib/growth-hunter/zip';
import {queryStep} from '../../../lib/posthog/async-conversions';
import {searchResearchEvidence} from '../../../lib/gsc/server';
import {bingPerformance} from '../../../lib/bing/server';
import {validateSnapshot} from '../../../lib/semrush/import';

export const dynamic='force-dynamic';
export const maxDuration=120;

async function sessions(period){
  const key=process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  if(!key||(process.env.POSTHOG_PROJECT_ID||'452683')!=='452683')throw Error('PostHog configuration');
  const query=zipQuery(period);
  let job={};
  const deadline=Date.now()+80000;
  while(Date.now()<deadline){
    job=await queryStep(query,job,{key});
    if(job.result)return job.result;
    await new Promise(resolve=>setTimeout(resolve,2000));
  }
  throw Error('PostHog timeout');
}

async function reports(client){
  const {data,error}=await client.from('semrush_snapshots').select('id,summary')
    .order('created_at',{ascending:false}).limit(100);
  if(error)throw error;
  const latest=new Map();
  for(const row of data){
    const {campaignId,scope,end}=row.summary;
    if(!['Bing','Google'].includes(scope?.engine))continue;
    const key=JSON.stringify([campaignId,scope.engine,scope.device,scope.location]);
    if(!latest.has(key)||latest.get(key).summary.end<end)latest.set(key,row);
  }
  const ids=[...latest.values()].slice(0,6).map(x=>x.id);
  if(!ids.length)return [];
  const response=await client.from('semrush_snapshots').select('input').in('id',ids);
  if(response.error)throw response.error;
  return response.data.map(x=>validateSnapshot(x.input));
}

async function analyze(client,period){
  const [post,google,bing,semrush]=await Promise.allSettled([
    sessions(period),searchResearchEvidence(),bingPerformance(),reports(client)
  ]);
  const g=google.value, snapshots=semrush.value||[];
  const weeks=bing.value?.pages?.rows.filter(r=>r.date>=period.start&&r.date<=period.end)||[];
  const dates=[...new Set(weeks.map(x=>x.date))].sort();
  const joined=joinEvidence(post.value,g,weeks,snapshots);
  return {...opportunities(joined),period,generated:new Date().toISOString(),
    google:g?.rows.length?{...g.period,limited:g.more,count:g.rows.length}:null,
    bing:dates.length?{first:dates[0],last:dates.at(-1),weeks:dates.length}:null,
    semrush:snapshots.map(s=>({...s.scope,end:s.end,count:s.rows.length}))};
}

// Only one authorized account. Deduplicate concurrent requests and briefly reuse complete results.
let cache,pending;
export async function GET(request){
  try{
    const client=await serverAuth();
    if(!client)return reply({error:'Sign in to continue.'},401);
    const {data,error}=await dashboardUser(client);
    if(error||!isOwner(data?.user))return reply({error:'Owner access required.'},403);
    await authorizeGrowth(client,growthEnabled());
    const period=windowDates();
    if(cache?.period.end===period.end&&Date.now()-Date.parse(cache.generated)<300000&&!new URL(request.url).searchParams.has('refresh'))return reply(cache);
    if(!pending)pending=analyze(client,period).finally(()=>{pending=null;});
    const result=await pending;
    cache=result.google&&result.bing&&result.semrush.length?result:null;
    return reply(result);
  }catch(error){
    if(error.status)return errorReply(error);
    return reply({error:'A complete PostHog ZIP comparison could not be verified. Retry or check PostHog coverage in Data sources.'},503);
  }
}
