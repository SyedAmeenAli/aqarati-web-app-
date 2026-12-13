// DEMO BACKEND ONLY: the Firebase Authentication endpoints at this site's own origin (auth emulator mode), when DEMO_BACKEND=1.
import { demoFirebase } from '../../../src/demo/backend';

export const dynamic = 'force-dynamic';
export const runtime = 'nodejs';

type Context = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, context: Context) {
  if (process.env.DEMO_BACKEND !== '1') return new Response(null, { status: 404 });
  const { path } = await context.params;
  return demoFirebase(request, 'identitytoolkit', `/${(path ?? []).join('/')}`);
}

export { handle as GET, handle as POST, handle as OPTIONS };
