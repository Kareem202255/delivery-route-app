// Serves the built dist/ the way a static host (Netlify, Cloudflare Pages, Vercel) does: files + SPA fallback,
// no /api, so cloud reading is off exactly as for testers. Usage: npm run preview:prod  (PREVIEW_PORT to change 4173)
import { createServer } from 'node:http';
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { createStaticHandler } from '../server/static.ts';

const dist = join(import.meta.dirname, '..', 'dist');
if (!existsSync(join(dist, 'index.html'))) {
  console.error('dist/ is missing. Run npm run build first.');
  process.exit(1);
}
const port = Number(process.env.PREVIEW_PORT) || 4173;
const handle = createStaticHandler(dist);

const server = createServer(async (req, res) => {
  if (!(await handle(req, res))) {
    res.writeHead(404, { 'Content-Type': 'text/plain; charset=utf-8' });
    res.end('Not found');
  }
});
server.listen(port, () => console.log(`Production build on http://localhost:${port} (static only, no /api)`));

const stop = () => server.close(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
