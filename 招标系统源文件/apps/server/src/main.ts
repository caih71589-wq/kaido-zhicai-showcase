import { buildApp } from './app.js';
import { cfg } from './config.js';

const app = await buildApp();
try {
  await app.listen({ port: cfg.PORT, host: cfg.HOST });
  app.log.info(`KaiDo Server listening on http://${cfg.HOST}:${cfg.PORT}`);
} catch (err) {
  app.log.error(err);
  process.exit(1);
}
