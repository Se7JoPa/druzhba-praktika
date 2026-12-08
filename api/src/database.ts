import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { Pool } from 'pg';

@Injectable()
export class Database extends Pool implements OnModuleDestroy {
  constructor() {
    const connectionString = process.env.DATABASE_URL;
    if (!connectionString) {
      throw new Error('Укажите DATABASE_URL в .env');
    }
    super({ connectionString });
  }

  async onModuleDestroy() {
    await this.end();
  }
}
