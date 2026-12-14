import { existsSync } from 'node:fs';
import { createServer } from 'node:http';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createApp } from './app.ts';
import { disabledReason, loadConfig } from './config.ts';
import { createProvider } from './providers/index.ts';

const root = fileURLToPath(new URL('..', import.meta.url));
const envFile = fileURLToPath(new URL('../.env', import.meta.url));
// Variables already set in the shell win over .env.
if (existsSync(envFile)) process.loadEnvFile(envFile);

const config = loadConfig(process.env);
config.staticDir = resolve(root, config.staticDir);
const provider = createProvider(config);

const server = createServer(createApp({ config, provider }));
server.requestTimeout = 60_000;
server.headersTimeout = 15_000;

server.listen(config.port, config.host, () => {
  const reason = disabledReason(config);
  console.log(`OCR server on http://${config.host ?? 'localhost'}:${config.port}`);
  console.log(reason ? `Cloud OCR off: ${reason}` : `Cloud OCR on: ${provider?.label}`);
  if (config.serveStatic) console.log(`Serving ${config.staticDir}${existsSync(config.staticDir) ? '' : ' (missing: run npm run build)'}`);
});

const stop = () => server.close(() => process.exit(0));
process.on('SIGINT', stop);
process.on('SIGTERM', stop);
