import type { NestExpressApplication } from '@nestjs/platform-express';
import { requestId, requireTrustedOrigin } from './common/http.js';
import { loadConfig } from './config.js';

/** Shared by main.ts and the tests, so both run the same pipeline. */
export function configureApp(app: NestExpressApplication) {
  const config = loadConfig();
  app.set('trust proxy', 'loopback');
  app.use(requestId);
  app.use(requireTrustedOrigin(config.webOrigins));
  // A student import of 500 rows is larger than the default 100 kB.
  app.useBodyParser('json', { limit: '300kb' });
  app.setGlobalPrefix('v1');
  app.enableShutdownHooks();
}
