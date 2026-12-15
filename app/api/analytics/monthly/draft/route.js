import { serverAuth } from '../../../../../lib/auth/server';
import { siteUrl } from '../../../../../lib/auth/config';
import { authorizeGrowth, growthEnabled } from '../../../../../lib/growth-hunter/access';
import { draftHandlers } from '../../../../../lib/monthly-draft-handlers';

const handlers=draftHandlers({
  access:async action=>authorizeGrowth(await serverAuth(),growthEnabled(),action),
  origin:siteUrl
});
export const GET=handlers.GET;
export const POST=handlers.POST;
