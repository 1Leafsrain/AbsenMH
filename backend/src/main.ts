import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import { AppModule } from './app.module.js';
import { loadConfig } from './config.js';
import { configureApp } from './configure-app.js';

const config = loadConfig();
const app = await NestFactory.create<NestExpressApplication>(AppModule);
configureApp(app);

if (!config.production) {
  const document = new DocumentBuilder().setTitle('School Platform API').setVersion('0.1').addCookieAuth('sid').build();
  SwaggerModule.setup('docs', app, () => SwaggerModule.createDocument(app, document));
}

// Local only by default; a deployment sets HOST explicitly.
await app.listen(config.port, process.env.HOST ?? '127.0.0.1');
