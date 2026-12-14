import { BadRequestException } from '@nestjs/common';
import Joi from 'joi';

const id = Joi.number().integer().min(1).max(2_147_483_647);
const text = (length: number) => Joi.string().trim().max(length);
export const fileLimit = 5 * 1024 * 1024;

export const inventory = {
  products: {
    fields: ['category_id', 'unit_id', 'sku', 'name', 'comment'],
    schema: Joi.object({
      category_id: id.required(),
      unit_id: id.required(),
      sku: text(40).required(),
      name: text(120).required(),
      comment: text(500).empty('').allow(null).default(null),
    }),
    select: `SELECT item.*, category.name AS category_name, unit.symbol AS unit_symbol
      FROM products item JOIN categories category ON category.id = item.category_id
      JOIN units unit ON unit.id = item.unit_id`,
    order: 'lower(item.name), item.id',
  },
  product_files: {
    fields: ['product_id', 'name', 'filename', 'data'],
    schema: Joi.object({
      product_id: id.required(),
      name: text(200).required(),
      filename: text(200).pattern(/^[^/\\\u0000-\u001f\u007f]+$/).optional(),
      content: Joi.string().max(Math.ceil(fileLimit / 3) * 4).base64().optional(),
    }).and('filename', 'content'),
    select: `SELECT item.id, item.product_id, item.name, item.filename, octet_length(item.data) AS size,
      item.created_at, item.updated_at, item.deleted_at, product.name AS product_name
      FROM product_files item JOIN products product ON product.id = item.product_id`,
    order: 'lower(item.name), item.id',
  },
  stock_movements: {
    fields: ['product_id', 'kind', 'quantity', 'occurred_at', 'from_warehouse_id', 'to_warehouse_id'],
    schema: Joi.object({
      product_id: id.required(),
      kind: Joi.string().valid('receipt', 'issue', 'transfer').required(),
      quantity: Joi.alternatives().try(
        Joi.string().pattern(/^\d{1,11}(\.\d{1,3})?$/),
        Joi.number().positive().less(100_000_000_000).precision(3).strict(),
      ).required(),
      occurred_at: Joi.date().iso().min('1900-01-01').max('now').required(),
      from_warehouse_id: id.allow(null).default(null),
      to_warehouse_id: id.allow(null).default(null),
    }),
    select: `SELECT item.*, product.name AS product_name, unit.symbol AS unit_symbol,
      origin.name AS from_warehouse_name, destination.name AS to_warehouse_name
      FROM stock_movements item JOIN products product ON product.id = item.product_id
      JOIN units unit ON unit.id = product.unit_id
      LEFT JOIN warehouses origin ON origin.id = item.from_warehouse_id
      LEFT JOIN warehouses destination ON destination.id = item.to_warehouse_id`,
    order: 'item.occurred_at DESC, item.id DESC',
  },
};

export type InventoryTable = keyof typeof inventory;
export type InventoryValues = Record<string, string | number | Date | Buffer | null | undefined>;

export function validateInventory(table: InventoryTable, input: unknown): InventoryValues {
  const { value, error } = inventory[table].schema.required().validate(input);
  if (error) {
    const labels: Record<string, string> = {
      name: 'название', sku: 'артикул', category_id: 'категория', unit_id: 'единица измерения',
      product_id: 'товар', filename: 'имя файла', content: 'содержимое файла', quantity: 'количество',
      occurred_at: 'дата и время', kind: 'вид операции', from_warehouse_id: 'склад отправления',
      to_warehouse_id: 'склад назначения', comment: 'комментарий',
    };
    const field = labels[String(error.details[0].path[0])];
    throw new BadRequestException(field ? `Проверьте поле «${field}».` : 'Проверьте поля записи.');
  }
  return value;
}
