import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';
import type { PoolClient } from 'pg';

@Injectable()
export class Database extends Pool implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('Укажите DATABASE_URL в .env');
    }
    super({ connectionString });
  }

  async write<T>(change: (connection: PoolClient) => Promise<T>) {
    const connection = await this.connect();
    try {
      await connection.query('BEGIN');
      // Serialize changes to the ledger and the records it references.
      await connection.query('SELECT pg_advisory_xact_lock(511, 1)');
      const result = await change(connection);
      await connection.query('COMMIT');
      return result;
    } catch (error) {
      await connection.query('ROLLBACK');
      throw error;
    } finally {
      connection.release();
    }
  }

  async onModuleDestroy() {
    await this.end();
  }
}
