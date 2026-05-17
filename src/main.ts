import { ValidationPipe, VersioningType } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { AllExceptionsFilter } from './common/filters/all-exceptions.filter';
import { JsonLoggerService } from './common/logging/json-logger.service';
import { ConfiguredSocketIoAdapter } from './realtime/configured-socket-io.adapter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, {
    bufferLogs: true,
  });
  const logger = app.get(JsonLoggerService);
  const config = app.get(ConfigService);

  app.useLogger(logger);
  app.enableShutdownHooks();
  app.enableCors({
    origin: config.get<string>('app.frontendOrigin'),
    credentials: true,
  });
  app.useWebSocketAdapter(new ConfiguredSocketIoAdapter(app, config));
  app.setGlobalPrefix(config.get<string>('app.apiPrefix') ?? 'api/v1');
  app.enableVersioning({ type: VersioningType.URI });
  app.useGlobalFilters(new AllExceptionsFilter(logger));
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
      transformOptions: { enableImplicitConversion: true },
    }),
  );

  await app.listen(config.get<number>('app.port') ?? 3000);
}

void bootstrap();
