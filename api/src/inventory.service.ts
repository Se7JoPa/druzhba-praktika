import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import type { PoolClient } from 'pg';
import { Database } from './database';
import { fileLimit, inventory, validateInventory } from './inventory';
import type { InventoryTable, InventoryValues } from './inventory';

@Injectable()
export class InventoryService {
  constructor(private readonly db: Database) {}

  async list(table: InventoryTable, status = 'active') {
    if (status !== 'active' && status !== 'archived') {
      throw new BadRequestException('Допустимые статусы: active и archived.');
    }
    const { select, order } = inventory[table];
    const archived = status === 'archived';
    return (await this.db.query(
      `${select} WHERE (item.deleted_at IS NOT NULL) = $1 ORDER BY ${order}`, [archived],
    )).rows;
  }

  async get(table: InventoryTable, id: number, connection: Database | PoolClient = this.db) {
    const { rows } = await connection.query(`${inventory[table].select} WHERE item.id = $1`, [id]);
    if (!rows[0]) throw new NotFoundException('Запись не найдена.');
    return rows[0];
  }

  async save(table: InventoryTable, id: number | null, input: unknown) {
    const values = validateInventory(table, input);
    if (table === 'product_files') this.prepareFile(values, id);
    if (table === 'stock_movements') this.checkMovement(values);

    try {
      return await this.db.write(async (connection) => {
        const previous = id === null ? null : await this.activeRow(connection, table, id);
        await this.checkReferences(connection, table, values);
        if (table === 'products' && previous && previous.unit_id !== values.unit_id) {
          const used = await connection.query('SELECT 1 FROM stock_movements WHERE product_id = $1 LIMIT 1', [id]);
          if (used.rowCount) throw new ConflictException('Единицу измерения нельзя изменить после складской операции.');
        }

        const fields = inventory[table].fields.filter((field) => values[field] !== undefined);
        const parameters = fields.map((field) => values[field]);
        const positions = fields.map((_, index) => `$${index + 1}`);
        const query = id === null
          ? `INSERT INTO ${table} (${fields.join(', ')}) VALUES (${positions.join(', ')}) RETURNING id`
          : `UPDATE ${table} SET ${fields.map((field, index) => `${field} = ${positions[index]}`).join(', ')},
              updated_at = now() WHERE id = $${fields.length + 1} RETURNING id`;
        const { rows } = await connection.query<{ id: number }>(query, id === null ? parameters : [...parameters, id]);

        if (table === 'stock_movements') {
          const products = [Number(values.product_id)];
          if (previous) products.push(previous.product_id);
          await this.checkBalances(connection, products);
        }
        return this.get(table, rows[0].id, connection);
      });
    } catch (error) {
      if (table === 'products' && typeof error === 'object' && error && 'code' in error && error.code === '23505') {
        throw new ConflictException('Товар с таким артикулом уже есть.');
      }
      throw error;
    }
  }

  async archive(table: InventoryTable, id: number) {
    await this.db.write(async (connection) => {
      const row = await this.activeRow(connection, table, id);
      if (table === 'products') {
        const { rows } = await connection.query(`
          SELECT EXISTS (SELECT 1 FROM product_files WHERE product_id = $1 AND deleted_at IS NULL)
            OR EXISTS (SELECT 1 FROM stock_movements WHERE product_id = $1 AND deleted_at IS NULL) AS used
        `, [id]);
        if (rows[0].used) throw new ConflictException('Сначала архивируйте связанные файлы и складские операции.');
      }
      await connection.query(`UPDATE ${table} SET deleted_at = now(), updated_at = now() WHERE id = $1`, [id]);
      if (table === 'stock_movements') await this.checkBalances(connection, [row.product_id]);
    });
  }

  async download(id: number) {
    const { rows } = await this.db.query<{ filename: string; data: Buffer }>(
      'SELECT filename, data FROM product_files WHERE id = $1', [id],
    );
    if (!rows[0]) throw new NotFoundException('Файл не найден.');
    return rows[0];
  }

  async balances() {
    return (await this.db.query(`
      SELECT product.id AS product_id, warehouse.id AS warehouse_id, product.sku,
        product.name AS product_name, warehouse.name AS warehouse_name, unit.symbol AS unit_symbol,
        sum(entry.delta) AS quantity
      FROM stock_entries entry
      JOIN products product ON product.id = entry.product_id
      JOIN units unit ON unit.id = product.unit_id
      JOIN warehouses warehouse ON warehouse.id = entry.warehouse_id
      GROUP BY product.id, warehouse.id, unit.symbol
      HAVING sum(entry.delta) <> 0
      ORDER BY lower(product.name), lower(warehouse.name), product.id, warehouse.id
    `)).rows;
  }

  async history(before?: number) {
    const { rows } = await this.db.query(`
      SELECT * FROM change_log WHERE ($1::integer IS NULL OR id < $1)
      ORDER BY id DESC LIMIT 101
    `, [before ?? null]);
    const items = rows.slice(0, 100);
    return { items, next: rows.length > 100 ? items.at(-1)?.id : null };
  }

  async historyEntry(id: number) {
    const { rows } = await this.db.query('SELECT * FROM change_log WHERE id = $1', [id]);
    if (!rows[0]) throw new NotFoundException('Запись истории не найдена.');
    return rows[0];
  }

  private prepareFile(values: InventoryValues, id: number | null) {
    if (typeof values.content !== 'string') {
      if (id === null) throw new BadRequestException('Выберите файл.');
      return;
    }
    const file = Buffer.from(values.content, 'base64');
    if (!file.length || file.length > fileLimit) throw new BadRequestException('Размер файла должен быть от 1 байта до 5 МБ.');
    values.data = file;
  }

  private checkMovement(values: InventoryValues) {
    if (Number(values.quantity) <= 0) throw new BadRequestException('Количество должно быть положительным.');
    const from = values.from_warehouse_id;
    const to = values.to_warehouse_id;
    const valid = {
      receipt: from === null && to !== null,
      issue: from !== null && to === null,
      transfer: from !== null && to !== null && from !== to,
    };
    if (!valid[values.kind as keyof typeof valid]) {
      throw new BadRequestException('Проверьте склады. Для перемещения выберите два разных склада.');
    }
  }

  private async activeRow(connection: PoolClient, table: InventoryTable, id: number) {
    const fields = table === 'stock_movements' ? 'id, product_id' : table === 'products' ? 'id, unit_id' : 'id';
    const { rows } = await connection.query(
      `SELECT ${fields} FROM ${table} WHERE id = $1 AND deleted_at IS NULL`, [id],
    );
    if (!rows[0]) throw new NotFoundException('Активная запись не найдена.');
    return rows[0];
  }

  private async checkReferences(connection: PoolClient, table: InventoryTable, values: InventoryValues) {
    const references = table === 'products'
      ? [['categories', values.category_id, 'категорию'], ['units', values.unit_id, 'единицу измерения']]
      : [['products', values.product_id, 'товар']];
    if (table === 'stock_movements') {
      references.push(['warehouses', values.from_warehouse_id, 'склад отправления']);
      references.push(['warehouses', values.to_warehouse_id, 'склад назначения']);
    }
    for (const [source, id, label] of references) {
      if (id === null) continue;
      const result = await connection.query(`SELECT 1 FROM ${source} WHERE id = $1 AND deleted_at IS NULL`, [id]);
      if (!result.rowCount) throw new BadRequestException(`Выберите действующую запись в поле «${label}».`);
    }
  }

  private async checkBalances(connection: PoolClient, products: number[]) {
    const { rows } = await connection.query(`
      SELECT product.name AS product, warehouse.name AS warehouse
      FROM (
        SELECT product_id, warehouse_id, sum(delta) OVER (
          PARTITION BY product_id, warehouse_id ORDER BY occurred_at, id
          ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW
        ) AS balance
        FROM stock_entries WHERE product_id = ANY($1::integer[])
      ) ledger
      JOIN products product ON product.id = ledger.product_id
      JOIN warehouses warehouse ON warehouse.id = ledger.warehouse_id
      WHERE balance < 0 LIMIT 1
    `, [products]);
    if (rows[0]) {
      throw new ConflictException(`Недостаточный остаток товара «${rows[0].product}» на складе «${rows[0].warehouse}» на дату операции.`);
    }
  }
}
