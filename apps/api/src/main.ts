import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
async function bootstrap() { const app = await NestFactory.create(AppModule); app.enableShutdownHooks(); app.enableCors({ origin: process.env.WEB_ORIGIN ?? 'http://localhost:81', credentials: true }); await app.listen(Number(process.env.PORT ?? 3001)); }
bootstrap();
