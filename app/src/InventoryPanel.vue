<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Archive, Download, Eye, Pencil, Plus, Search, X } from 'lucide-vue-next';
import { apiRequest, request } from './api';
import { addLabels, columns, displayChange, displayDate, fieldLabels, movementNames, sections } from './inventory';
import type { EditableSection, InventoryRow, MovementKind, Section } from './inventory';
import type { Entry, Status } from './dictionaries';

const props = defineProps<{ section: Section }>();
const config = sections[props.section];
const headers = columns[props.section];
const editable = Object.hasOwn(addLabels, props.section);
const addLabel = editable ? addLabels[props.section as EditableSection] : '';
const endpoint = `/api/inventory/${props.section}`;

const entries = ref<InventoryRow[]>([]);
const status = ref<Status>('active');
const search = ref('');
const next = ref<number | null>(null);
const loading = ref(false);
const listError = ref('');
const notice = ref('');
const dialog = ref<'edit' | 'archive' | 'details' | null>(null);
const dialogOpen = computed({ get: () => dialog.value !== null, set: (value) => { if (!value) dialog.value = null; } });
const selected = ref<InventoryRow | null>(null);
const categories = ref<Entry[]>([]);
const units = ref<Entry[]>([]);
const warehouses = ref<Entry[]>([]);
const products = ref<InventoryRow[]>([]);
const busy = ref(false);
const dialogError = ref('');
const attachment = ref<File | null>(null);
const draft = ref(newDraft());
let requestVersion = 0;

const filtered = computed(() => {
  const term = search.value.trim().toLocaleLowerCase('ru');
  return entries.value.filter((row) =>
    headers.some((column) => String(column.value(row) ?? '').toLocaleLowerCase('ru').includes(term)),
  );
});
const required = (value: string) => Boolean(value?.trim()) || 'Заполните поле.';

function newDraft(row?: InventoryRow) {
  const time = row?.occurred_at ? new Date(row.occurred_at) : new Date();
  const local = new Date(time.getTime() - time.getTimezoneOffset() * 60000);
  return {
    name: row?.name ?? '', sku: row?.sku ?? '', comment: row?.comment ?? '',
    category_id: row?.category_id ?? null, unit_id: row?.unit_id ?? null,
    product_id: row?.product_id ?? null, kind: row?.kind ?? 'receipt' as MovementKind,
    quantity: row?.quantity ?? '', occurred_at: local.toISOString().slice(0, 23),
    from_warehouse_id: row?.from_warehouse_id ?? null, to_warehouse_id: row?.to_warehouse_id ?? null,
  };
}

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Не удалось выполнить операцию.';
}

async function load(more = false) {
  const version = ++requestVersion;
  loading.value = true;
  listError.value = '';
  try {
    if (props.section === 'history') {
      const cursor = more ? `?before=${next.value}` : '';
      const result = await apiRequest<{ items: InventoryRow[]; next: number | null }>(endpoint + cursor);
      if (version !== requestVersion) return;
      entries.value = more ? [...entries.value, ...result.items] : result.items;
      next.value = result.next;
    } else {
      const result = await apiRequest<InventoryRow[]>(endpoint + (editable ? `?status=${status.value}` : ''));
      if (version === requestVersion) entries.value = result;
    }
  } catch (error) {
    if (version === requestVersion) listError.value = errorMessage(error);
  } finally {
    if (version === requestVersion) loading.value = false;
  }
}

function changeStatus(value: Status) {
  if (value === status.value) return;
  status.value = value;
  entries.value = [];
  notice.value = '';
  void load();
}

onMounted(() => { void load(); });

async function showEditor(row?: InventoryRow) {
  selected.value = row ?? null;
  draft.value = newDraft(row);
  attachment.value = null;
  dialogError.value = '';
  dialog.value = 'edit';
  busy.value = true;
  try {
    if (props.section === 'products') {
      [categories.value, units.value] = await Promise.all([request<Entry[]>('categories'), request<Entry[]>('units')]);
    } else {
      products.value = await apiRequest<InventoryRow[]>('/api/inventory/products');
      if (props.section === 'movements') warehouses.value = await request<Entry[]>('warehouses');
    }
  } catch (error) {
    dialogError.value = errorMessage(error);
  } finally {
    busy.value = false;
  }
}

function showDialog(kind: 'archive' | 'details', row: InventoryRow) {
  selected.value = row;
  dialogError.value = '';
  dialog.value = kind;
}

function readAttachment(file: File) {
  if (file.size < 1 || file.size > 5 * 1024 * 1024) throw new Error('Выберите файл размером до 5 МБ.');
  return new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(',')[1] ?? '');
    reader.onerror = () => reject(new Error('Не удалось прочитать файл.'));
    reader.readAsDataURL(file);
  });
}

async function payload() {
  const row = draft.value;
  if (props.section === 'products') {
    return { name: row.name, sku: row.sku, category_id: row.category_id, unit_id: row.unit_id, comment: row.comment };
  }
  if (props.section === 'files') {
    const base = { product_id: row.product_id, name: row.name };
    if (!attachment.value) return base;
    return { ...base, filename: attachment.value.name, content: await readAttachment(attachment.value) };
  }
  return {
    product_id: row.product_id, kind: row.kind, quantity: row.quantity.trim().replace(',', '.'),
    occurred_at: new Date(row.occurred_at).toISOString(),
    from_warehouse_id: row.kind === 'receipt' ? null : row.from_warehouse_id,
    to_warehouse_id: row.kind === 'issue' ? null : row.to_warehouse_id,
  };
}

async function submit() {
  if (busy.value) return;
  busy.value = true;
  dialogError.value = '';
  try {
    const editing = selected.value;
    const url = endpoint + (editing ? `/${editing.id}` : '');
    if (dialog.value === 'archive') {
      await apiRequest<void>(url, { method: 'DELETE' });
      notice.value = 'Запись перенесена в архив.';
    } else {
      await apiRequest<InventoryRow>(url, {
        method: editing ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(await payload()),
      });
      notice.value = editing ? 'Изменения сохранены.' : 'Запись добавлена.';
      status.value = 'active';
      search.value = '';
    }
    dialog.value = null;
    await load();
  } catch (error) {
    dialogError.value = errorMessage(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <main>
    <header class="page-header">
      <h1>{{ config.title }}</h1>
      <q-btn v-if="editable" unelevated color="primary" no-caps class="primary-button" @click="showEditor()">
        <Plus :size="17" aria-hidden="true" /> {{ addLabel }}
      </q-btn>
    </header>

    <div v-if="notice" class="feedback" role="status">
      {{ notice }}
      <button type="button" class="icon-button" aria-label="Закрыть уведомление" @click="notice = ''"><X :size="17" /></button>
    </div>

    <section class="list-panel" :aria-label="config.title">
      <div class="toolbar">
        <div v-if="editable" class="tabs" role="group" aria-label="Статус записей">
          <button type="button" :class="{ selected: status === 'active' }" :aria-pressed="status === 'active'" @click="changeStatus('active')">Активные</button>
          <button type="button" :class="{ selected: status === 'archived' }" :aria-pressed="status === 'archived'" @click="changeStatus('archived')">Архив</button>
        </div>
        <label class="search inventory-tools">
          <Search :size="17" aria-hidden="true" />
          <input v-model="search" type="search" aria-label="Поиск записей" placeholder="Поиск в списке">
        </label>
      </div>
      <div v-if="listError" class="empty-state" role="alert">
        <p>{{ listError }}</p>
        <q-btn outline color="primary" no-caps label="Повторить" @click="load()" />
      </div>
      <div v-else-if="loading && !entries.length" class="empty-state" role="status">
        <q-spinner color="primary" size="26px" /><p>Загрузка записей…</p>
      </div>
      <div v-else-if="filtered.length === 0" class="empty-state">
        <span class="empty-icon"><component :is="config.icon" :size="25" aria-hidden="true" /></span>
        <strong>{{ search.trim() ? 'Ничего не найдено' : status === 'archived' ? 'Архив пуст' : 'Записей пока нет' }}</strong>
      </div>
      <div v-else class="table-scroll" :aria-busy="loading">
        <table>
          <thead>
            <tr>
              <th v-for="column in headers" :key="column.label" scope="col">{{ column.label }}</th>
              <th v-if="section !== 'balances'" class="actions-heading" scope="col">{{ status === 'archived' ? 'Архив' : 'Действия' }}</th>
            </tr>
          </thead>
          <tbody>
            <tr v-for="row in filtered" :key="row.id ?? `${row.product_id}:${row.warehouse_id}`">
              <th scope="row">{{ headers[0].value(row) ?? '—' }}</th>
              <td v-for="column in headers.slice(1)" :key="column.label">{{ column.value(row) ?? '—' }}</td>
              <td v-if="section !== 'balances'" class="entry-actions">
                <a v-if="section === 'files'" class="icon-button inventory-download" :href="`${endpoint}/${row.id}/download`" title="Скачать файл" aria-label="Скачать файл"><Download :size="17" /></a>
                <button v-if="section === 'history'" class="icon-button" type="button" title="Посмотреть изменения" aria-label="Посмотреть изменения" @click="showDialog('details', row)"><Eye :size="17" /></button>
                <template v-if="editable && status === 'active'">
                  <button class="icon-button" type="button" aria-label="Редактировать" title="Редактировать" :disabled="loading" @click="showEditor(row)"><Pencil :size="17" /></button>
                  <button class="icon-button archive-action" type="button" aria-label="Перенести в архив" title="Перенести в архив" :disabled="loading" @click="showDialog('archive', row)"><Archive :size="17" /></button>
                </template>
                <span v-else-if="row.deleted_at">{{ displayDate(row.deleted_at) }}</span>
              </td>
            </tr>
          </tbody>
        </table>
      </div>
      <div v-if="next !== null && !listError" class="history-more">
        <q-btn flat no-caps color="primary" label="Показать ещё" :loading="loading" @click="load(true)" />
      </div>
    </section>
  </main>

  <q-dialog v-model="dialogOpen" :persistent="busy" aria-labelledby="inventory-dialog-title">
    <q-card class="dialog-card" :class="{ 'history-card': dialog === 'details' }">
      <div class="dialog-heading">
        <h2 id="inventory-dialog-title">{{ dialog === 'details' ? 'Изменённые поля' : dialog === 'archive' ? 'Перенести в архив?' : selected ? 'Редактировать запись' : addLabel }}</h2>
        <button type="button" class="icon-button" aria-label="Закрыть" :disabled="busy" @click="dialogOpen = false"><X :size="20" /></button>
      </div>

      <div v-if="dialog === 'details'" class="table-scroll">
        <table>
          <thead><tr><th scope="col">Поле</th><th scope="col">Было</th><th scope="col">Стало</th></tr></thead>
          <tbody>
            <tr v-for="(change, field) in selected?.changed_fields" :key="field">
              <th scope="row">{{ fieldLabels[field] ?? field }}</th>
              <td>{{ displayChange(field, change.before) }}</td>
              <td>{{ displayChange(field, change.after) }}</td>
            </tr>
          </tbody>
        </table>
      </div>

      <q-form v-else class="entry-form" @submit="submit">
        <p v-if="dialog === 'archive'" class="confirmation-text">Запись останется доступна на вкладке «Архив».</p>
        <template v-else>
          <q-input v-if="section !== 'movements'" v-model="draft.name" outlined dense label="Название *" :maxlength="section === 'products' ? 120 : 200" :rules="[required]" />
          <template v-if="section === 'products'">
            <q-input v-model="draft.sku" outlined dense label="Артикул *" maxlength="40" :rules="[required]" />
            <label class="inventory-field">Категория *
              <select v-model="draft.category_id" aria-label="Категория *" required>
                <option :value="null" disabled>Выберите категорию</option>
                <option v-for="item in categories" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <label class="inventory-field">Единица измерения *
              <select v-model="draft.unit_id" aria-label="Единица измерения *" required>
                <option :value="null" disabled>Выберите единицу измерения</option>
                <option v-for="item in units" :key="item.id" :value="item.id">{{ item.name }} ({{ item.symbol }})</option>
              </select>
            </label>
            <q-input v-model="draft.comment" outlined dense label="Комментарий" type="textarea" autogrow maxlength="500" />
          </template>
          <label v-else class="inventory-field">Продукт *
            <select v-model="draft.product_id" aria-label="Продукт *" required>
              <option :value="null" disabled>Выберите продукт</option>
              <option v-for="item in products" :key="item.id" :value="item.id">{{ item.name }} ({{ item.sku }})</option>
            </select>
          </label>
          <label v-if="section === 'files'" class="inventory-field">
            {{ selected ? 'Заменить файл' : 'Файл *' }}
            <input type="file" :required="!selected" @change="attachment = ($event.target as HTMLInputElement).files?.[0] ?? null">
            <small>{{ selected ? `Текущий файл: ${selected.filename}. ` : '' }}До 5 МБ.</small>
          </label>
          <template v-if="section === 'movements'">
            <label class="inventory-field">Вид операции
              <select v-model="draft.kind" aria-label="Вид операции">
                <option v-for="(name, key) in movementNames" :key="key" :value="key">{{ name }}</option>
              </select>
            </label>
            <label v-if="draft.kind !== 'receipt'" class="inventory-field">Склад отправления *
              <select v-model="draft.from_warehouse_id" aria-label="Склад отправления *" required>
                <option :value="null" disabled>Выберите склад</option>
                <option v-for="item in warehouses" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <label v-if="draft.kind !== 'issue'" class="inventory-field">Склад назначения *
              <select v-model="draft.to_warehouse_id" aria-label="Склад назначения *" required>
                <option :value="null" disabled>Выберите склад</option>
                <option v-for="item in warehouses" :key="item.id" :value="item.id">{{ item.name }}</option>
              </select>
            </label>
            <q-input v-model="draft.quantity" outlined dense label="Количество *" inputmode="decimal" :rules="[required]" />
            <label class="inventory-field">Дата и время *
              <input v-model="draft.occurred_at" type="datetime-local" step="0.001" required>
            </label>
          </template>
        </template>

        <p v-if="dialogError" class="dialog-error" role="alert">{{ dialogError }}</p>
        <div class="dialog-actions">
          <q-btn flat no-caps label="Отмена" :disable="busy" @click="dialogOpen = false" />
          <q-btn unelevated no-caps :color="dialog === 'archive' ? 'negative' : 'primary'"
            :label="dialog === 'archive' ? 'В архив' : 'Сохранить'" type="submit" :loading="busy" />
        </div>
      </q-form>
    </q-card>
  </q-dialog>
</template>
