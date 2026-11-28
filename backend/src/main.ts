import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { GlobalDomainExceptionFilter } from './app/infrastructure/http/filters/domain-exception.filter';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);
  app.enableCors();
  app.useGlobalFilters(new GlobalDomainExceptionFilter());
  await app.listen(process.env.PORT ?? 3000);
}

bootstrap();
