import { serverAuth } from '../../../../lib/auth/server';
import { authorizeGrowth, growthEnabled } from '../../../../lib/growth-hunter/access';
import { reportingPeriod, DateRangeError } from '../../../../lib/posthog/period';
import { posthogMonth } from '../../../../lib/posthog/monthly';
import { runPostHogQuery } from '../../../../lib/posthog/query';

export const maxDuration = 240;
const reply = (body,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'private, no-store'}});

export async function GET(request) {
  try {
    await authorizeGrowth(await serverAuth(),growthEnabled());
  } catch (error) {
    return reply({error:'Monthly reporting requires dashboard access.'},[401,403,404].includes(error.status)?error.status:503);
  }
  const params = new URL(request.url).searchParams;
  const key = process.env.POSTHOG_PERSONAL_API_KEY?.trim();
  const project = process.env.POSTHOG_PROJECT_ID || '452683';
  const host = (process.env.POSTHOG_HOST || 'https://us.posthog.com').replace(/\/$/,'');
  try {
    const period = reportingPeriod({mode:'month',month:params.get('month')});
    if (!key || host!=='https://us.posthog.com' || project!=='452683') throw Error('PostHog configuration');
    return reply(await posthogMonth(period,query=>runPostHogQuery({host,project,key,query}),params.get('pages')==='1'));
  } catch (error) {
    if (error instanceof DateRangeError) return reply({error:error.message},400);
    return reply({error:'Monthly traffic could not be loaded.'},503);
  }
}
