import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Database } from './database';
import { Dictionary, dictionaryConfig, validateFields } from './dictionaries';

@Injectable()
export class DictionariesService {
  constructor(private readonly db: Database) {}

  async list(dictionary: Dictionary, status = 'active') {
    if (status !== 'active' && status !== 'archived') {
      throw new BadRequestException('Допустимые статусы: active и archived.');
    }

    const deleted = status === 'archived' ? 'IS NOT NULL' : 'IS NULL';
    const result = await this.db.query(
      `${this.select(dictionary)} WHERE item.deleted_at ${deleted} ORDER BY lower(item.name), item.id`,
    );
    return result.rows;
  }

  async get(dictionary: Dictionary, id: number, connection: Database | PoolClient = this.db) {
    const result = await connection.query(`${this.select(dictionary)} WHERE item.id = $1`, [id]);
    if (result.rowCount === 0) {
      throw new NotFoundException('Запись не найдена.');
    }
    return result.rows[0];
  }

  async save(dictionary: Dictionary, id: number | null, input: unknown) {
    const values = validateFields(dictionary, input);
    const { fields } = dictionaryConfig(dictionary);
    const parameters = fields.map((field) => values[field]);
    const positions = fields.map((_, index) => `$${index + 1}`);

    return this.write(dictionary, async (connection) => {
      if (dictionary === 'categories' && typeof values.parent_id === 'number') {
        await this.checkParent(connection, id, values.parent_id);
      }

      if (id === null) {
        const result = await connection.query<{ id: number }>(
          `INSERT INTO ${dictionary} (${fields.join(', ')})
           VALUES (${positions.join(', ')}) RETURNING id`,
          parameters,
        );
        return this.get(dictionary, result.rows[0].id, connection);
      }

      const assignments = fields.map((field, index) => `${field} = ${positions[index]}`);
      const result = await connection.query(
        `UPDATE ${dictionary} SET ${assignments.join(', ')}, updated_at = now()
         WHERE id = $${parameters.length + 1} AND deleted_at IS NULL`,
        [...parameters, id],
      );
      this.requireActive(result.rowCount);
      return this.get(dictionary, id, connection);
    });
  }

  async archive(dictionary: Dictionary, id: number) {
    await this.write(dictionary, async (connection) => {
      if (dictionary === 'categories') {
        const children = await connection.query(
          'SELECT 1 FROM categories WHERE parent_id = $1 AND deleted_at IS NULL LIMIT 1', [id],
        );
        if (children.rowCount) {
          throw new ConflictException('Сначала переместите или удалите вложенные категории.');
        }
      }

      const usage = {
        categories: 'SELECT 1 FROM products WHERE category_id = $1 AND deleted_at IS NULL LIMIT 1',
        units: 'SELECT 1 FROM products WHERE unit_id = $1 AND deleted_at IS NULL LIMIT 1',
        warehouses: `SELECT 1 FROM stock_movements WHERE deleted_at IS NULL
          AND (from_warehouse_id = $1 OR to_warehouse_id = $1) LIMIT 1`,
      };
      if ((await connection.query(usage[dictionary], [id])).rowCount) {
        throw new ConflictException('Запись используется в действующих товарах или складских операциях.');
      }

      const result = await connection.query(
        `UPDATE ${dictionary} SET deleted_at = now(), updated_at = now()
         WHERE id = $1 AND deleted_at IS NULL`, [id],
      );
      this.requireActive(result.rowCount);
    });
  }

  private select(dictionary: Dictionary) {
    if (dictionary === 'categories') {
      return `SELECT item.*, parent.name AS parent_name FROM categories item
              LEFT JOIN categories parent ON parent.id = item.parent_id`;
    }
    return `SELECT item.* FROM ${dictionary} item`;
  }

  private requireActive(rowCount: number | null) {
    if (!rowCount) {
      throw new NotFoundException('Активная запись не найдена.');
    }
  }

  private async checkParent(connection: PoolClient, id: number | null, parentId: number) {
    const ancestors = await connection.query<{ id: number }>(`
      WITH RECURSIVE ancestors AS (
        SELECT id, parent_id FROM categories WHERE id = $1 AND deleted_at IS NULL
        UNION
        SELECT category.id, category.parent_id FROM categories category
        JOIN ancestors ON category.id = ancestors.parent_id
      )
      SELECT id FROM ancestors
    `, [parentId]);

    if (ancestors.rows.length === 0) {
      throw new BadRequestException('Выберите существующую активную категорию.');
    }
    if (ancestors.rows.some((ancestor) => ancestor.id === id)) {
      throw new BadRequestException('Категорию нельзя вложить в саму себя или в её подкатегорию.');
    }
  }

  private async write<T>(dictionary: Dictionary, change: (client: PoolClient) => Promise<T>) {
    try {
      return await this.db.write(change);
    } catch (error) {
      if (typeof error === 'object' && error !== null && 'code' in error && error.code === '23505') {
        throw new ConflictException(dictionaryConfig(dictionary).duplicateMessage);
      }
      throw error;
    }
  }
}
