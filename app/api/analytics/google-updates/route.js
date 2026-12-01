import {normalizeGoogleUpdates} from '../../../../lib/google-updates';
export const runtime = 'nodejs';
export async function GET() {
  try {
    const response=await fetch('https://status.search.google.com/incidents.json',{next:{revalidate:3600},signal:AbortSignal.timeout(12000)});
    if (!response.ok) throw new Error('Google feed unavailable');
    return Response.json({updates:normalizeGoogleUpdates(await response.json()),retrievedAt:new Date().toISOString()},{headers:{'Cache-Control':'public, max-age=300'}});
  } catch {
    return Response.json({error:'Google update history is temporarily unavailable.'},{status:503,headers:{'Cache-Control':'no-store'}});
  }
}
