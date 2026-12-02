import {dashboardUser} from '../../../../lib/auth/access';
import {serverAuth} from '../../../../lib/auth/server';
import {isTeamUser} from '../../../../lib/auth/config';
import {bingPerformance} from '../../../../lib/bing/server';
export const maxDuration=150;
export const dynamic='force-dynamic';
export const runtime='nodejs';
const reply=(body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});
export async function GET() {
  const client=await serverAuth();
  if(!client)return reply({error:'Sign in to view Bing performance.'},401);
  const {data,error}=await dashboardUser(client);
  if(error||!isTeamUser(data.user))return reply({error:'Sign in to view Bing performance.'},401);
  try{return reply(await bingPerformance());}
  catch(error){return reply({error:error.message},503);}
}
