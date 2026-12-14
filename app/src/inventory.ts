import { ArrowLeftRight, ClipboardList, FileText, Package, Warehouse } from 'lucide-vue-next';

export const sections = {
  products: { title: 'Продукты', icon: Package },
  files: { title: 'Файлы продуктов', icon: FileText },
  movements: { title: 'Складские операции', icon: ArrowLeftRight },
  balances: { title: 'Остатки', icon: Warehouse },
  history: { title: 'История изменений', icon: ClipboardList },
};

export type Section = keyof typeof sections;
export type EditableSection = 'products' | 'files' | 'movements';
type Cell = string | number | null | undefined;

export interface Change { before: Cell; after: Cell }
export interface InventoryRow {
  id: number;
  name?: string;
  sku?: string;
  comment?: string | null;
  category_id?: number;
  category_name?: string;
  unit_id?: number;
  unit_symbol?: string;
  product_id?: number;
  product_name?: string;
  warehouse_id?: number;
  warehouse_name?: string;
  filename?: string;
  size?: number;
  kind?: MovementKind;
  quantity?: string;
  from_warehouse_id?: number | null;
  to_warehouse_id?: number | null;
  from_warehouse_name?: string;
  to_warehouse_name?: string;
  deleted_at?: string | null;
  occurred_at?: string;
  user_id?: number | null;
  entity_type?: string;
  entity_id?: number;
  operation?: string;
  changed_fields?: Record<string, Change>;
}

export const movementNames = { receipt: 'Приход', issue: 'Расход', transfer: 'Перемещение' };
export type MovementKind = keyof typeof movementNames;

export const fieldLabels: Record<string, string> = {
  name: 'Название', code: 'Код', address: 'Адрес', comment: 'Комментарий',
  parent_id: 'Родительская категория', symbol: 'Обозначение', sku: 'Артикул',
  category_id: 'Категория', unit_id: 'Единица измерения', product_id: 'Продукт',
  filename: 'Имя файла', file_content: 'Содержимое файла', kind: 'Вид операции',
  quantity: 'Количество', occurred_at: 'Дата операции', deleted_at: 'Дата архивации',
  from_warehouse_id: 'Склад отправления', to_warehouse_id: 'Склад назначения',
};
const entities: Record<string, string> = {
  warehouses: 'Склад', categories: 'Категория', units: 'Единица измерения',
  products: 'Продукт', product_files: 'Файл продукта', stock_movements: 'Складская операция',
};
const actions: Record<string, string> = { create: 'Создание', update: 'Изменение', archive: 'Архивация' };

const date = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'short', timeStyle: 'short' });
export function displayDate(value?: string | null) {
  return value ? date.format(new Date(value)) : '—';
}

export function displayChange(field: string, value: Cell) {
  if (value == null) return '—';
  if (field === 'kind') return movementNames[value as MovementKind] ?? String(value);
  if (field === 'file_content' && value === 'replaced') return 'Файл заменён';
  if (field === 'occurred_at' || field === 'deleted_at') return displayDate(String(value));
  return String(value);
}

function quantity(row: InventoryRow) {
  return `${String(row.quantity).replace(/(\.\d*?[1-9])0+$|\.0+$/, '$1').replace('.', ',')} ${row.unit_symbol ?? ''}`;
}

export const addLabels = { products: 'Добавить продукт', files: 'Добавить файл', movements: 'Добавить операцию' };

type Column = { label: string; value: (row: InventoryRow) => Cell };
export const columns: Record<Section, Column[]> = {
  products: [
    { label: 'Название', value: (row) => row.name },
    { label: 'Артикул', value: (row) => row.sku },
    { label: 'Категория', value: (row) => row.category_name },
    { label: 'Ед. изм.', value: (row) => row.unit_symbol },
    { label: 'Комментарий', value: (row) => row.comment },
  ],
  files: [
    { label: 'Название', value: (row) => row.name },
    { label: 'Продукт', value: (row) => row.product_name },
    { label: 'Файл', value: (row) => row.filename },
    { label: 'Размер', value: (row) => row.size ? `${Math.ceil(row.size / 1024)} КБ` : '—' },
  ],
  movements: [
    { label: 'Продукт', value: (row) => row.product_name },
    { label: 'Операция', value: (row) => row.kind && movementNames[row.kind] },
    { label: 'Количество', value: quantity },
    { label: 'Откуда', value: (row) => row.from_warehouse_name },
    { label: 'Куда', value: (row) => row.to_warehouse_name },
    { label: 'Дата', value: (row) => displayDate(row.occurred_at) },
  ],
  balances: [
    { label: 'Продукт', value: (row) => row.product_name },
    { label: 'Артикул', value: (row) => row.sku },
    { label: 'Склад', value: (row) => row.warehouse_name },
    { label: 'Остаток', value: quantity },
  ],
  history: [
    { label: 'Дата', value: (row) => displayDate(row.occurred_at) },
    { label: 'Кто изменил', value: (row) => row.user_id ? `#${row.user_id}` : 'Без входа' },
    { label: 'Объект', value: (row) => `${entities[row.entity_type ?? ''] ?? row.entity_type} #${row.entity_id}` },
    { label: 'Действие', value: (row) => actions[row.operation ?? ''] },
  ],
};
