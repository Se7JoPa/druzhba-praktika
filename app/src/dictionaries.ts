import { FolderTree, Ruler, Warehouse } from 'lucide-vue-next';

export type Dictionary = 'warehouses' | 'categories' | 'units';
export type Status = 'active' | 'archived';
export interface Entry {
  id: number;
  name: string;
  code?: string;
  address?: string | null;
  symbol?: string;
  parent_id?: number | null;
  parent_name?: string | null;
  comment: string | null;
  deleted_at: string | null;
}
export interface EntryDraft {
  name: string;
  code: string;
  address: string;
  symbol: string;
  parent_id: number | null;
  comment: string;
}

export const dictionaries = {
  warehouses: { title: 'Склады', add: 'Добавить склад', icon: Warehouse, detail: 'Код', secondary: 'Адрес' },
  categories: { title: 'Категории', add: 'Добавить категорию', icon: FolderTree, detail: 'Родительская категория', secondary: '' },
  units: { title: 'Единицы измерения', add: 'Добавить единицу', icon: Ruler, detail: 'Обозначение', secondary: '' },
};

export function blankDraft(): EntryDraft {
  return { name: '', code: '', address: '', symbol: '', parent_id: null, comment: '' };
}

export function toDraft(entry: Entry): EntryDraft {
  return {
    name: entry.name,
    code: entry.code ?? '',
    address: entry.address ?? '',
    symbol: entry.symbol ?? '',
    parent_id: entry.parent_id ?? null,
    comment: entry.comment ?? '',
  };
}

export function toPayload(dictionary: Dictionary, draft: EntryDraft) {
  const common = { name: draft.name, comment: draft.comment || null };
  switch (dictionary) {
    case 'warehouses': return { ...common, code: draft.code, address: draft.address || null };
    case 'categories': return { ...common, parent_id: draft.parent_id };
    case 'units': return { ...common, symbol: draft.symbol };
  }
}

export function detailFor(dictionary: Dictionary, entry: Entry) {
  switch (dictionary) {
    case 'warehouses': return entry.code;
    case 'categories': return entry.parent_name ?? 'Корневая категория';
    case 'units': return entry.symbol;
  }
}
