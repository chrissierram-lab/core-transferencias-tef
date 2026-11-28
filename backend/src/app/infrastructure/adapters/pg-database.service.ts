import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool, PoolClient, QueryResult, QueryResultRow } from 'pg';

@Injectable()
export class PgDatabaseService implements OnModuleDestroy {
  private readonly pool = new Pool({
    host: process.env.DB_HOST ?? 'localhost',
    port: Number(process.env.DB_PORT ?? 5432),
    user: process.env.DB_USER ?? 'app',
    password: process.env.DB_PASSWORD ?? 'app',
    database: process.env.DB_NAME ?? 'banco',
  });

  query<T extends QueryResultRow = any>(
    text: string,
    params?: unknown[],
  ): Promise<QueryResult<T>> {
    return this.pool.query<T>(text, params as any[]);
  }

  connect(): Promise<PoolClient> {
    return this.pool.connect();
  }

  async onModuleDestroy(): Promise<void> {
    await this.pool.end();
  }

  // pg devuelve BIGINT como string; se rechaza cualquier valor fuera del rango entero seguro de JS
  static parseSafeBigInt(valor: string | number, campo: string): number {
    const num = Number(valor);
    if (!Number.isSafeInteger(num)) {
      throw new Error(
        `El valor del campo "${campo}" (${valor}) excede el rango entero seguro`,
      );
    }
    return num;
  }
}
