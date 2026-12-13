// DEMO BACKEND ONLY: answers the browser's API calls with the stand-in API when DEMO_BACKEND=1; a 404 otherwise.
import { demoApi } from '../../../../src/demo/backend';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, context: Context) {
  if (process.env.DEMO_BACKEND !== '1') return new Response(null, { status: 404 });
  const { path } = await context.params;
  return demoApi(request, `/${(path ?? []).join('/')}`);
}

export { handle as GET, handle as POST, handle as PATCH, handle as PUT, handle as DELETE, handle as OPTIONS };
