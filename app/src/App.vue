<script setup lang="ts">
import { computed, onMounted, onUnmounted, ref, watch } from 'vue';
import { Archive, Boxes, ChevronRight, CircleAlert, Pencil, Plus, Search, X } from 'lucide-vue-next';
import { request } from './api';
import { blankDraft, detailFor, dictionaries, toDraft, toPayload } from './dictionaries';
import type { Dictionary, Entry, Status } from './dictionaries';

function currentDictionary(): Dictionary {
  const value = location.hash.slice(1);
  return Object.hasOwn(dictionaries, value) ? value as Dictionary : 'warehouses';
}

const dictionary = ref<Dictionary>(currentDictionary());
const config = computed(() => dictionaries[dictionary.value]);
const status = ref<Status>('active');
const search = ref('');
const activeEntries = ref<Entry[]>([]);
const archivedEntries = ref<Entry[]>([]);
const loading = ref(false);
const listError = ref('');
const feedback = ref('');
const editorOpen = ref(false);
const editing = ref<Entry | null>(null);
const archiving = ref<Entry | null>(null);
const archiveOpen = computed({
  get: () => archiving.value !== null,
  set: (open) => { if (!open) archiving.value = null; },
});
const draft = ref(blankDraft());
const busy = ref(false);
const dialogError = ref('');
let loadVersion = 0;

const visibleEntries = computed(() => {
  const entries = status.value === 'active' ? activeEntries.value : archivedEntries.value;
  const query = search.value.trim().toLocaleLowerCase('ru');
  return entries.filter((entry) => [entry.name, entry.code, entry.symbol, entry.parent_name, entry.address, entry.comment]
    .some((value) => value?.toLocaleLowerCase('ru').includes(query)));
});

const parentOptions = computed(() => {
  const parents = new Map(activeEntries.value.map((entry) => [entry.id, entry]));
  const options = [{ label: 'Без родительской категории', value: null as number | null }];
  for (const candidate of activeEntries.value) {
    const names: string[] = [];
    let item: Entry | undefined = candidate;
    while (item && item.id !== editing.value?.id) {
      names.unshift(item.name);
      item = item.parent_id == null ? undefined : parents.get(item.parent_id);
    }
    if (!item) {
      options.push({ label: names.join(' / '), value: candidate.id });
    }
  }
  return options;
});

const required = (value: string) => Boolean(value?.trim()) || 'Заполните поле.';
const dateFormat = new Intl.DateTimeFormat('ru-RU', { dateStyle: 'medium' });

function errorMessage(error: unknown) {
  return error instanceof Error ? error.message : 'Не удалось выполнить операцию.';
}

async function loadEntries() {
  const version = ++loadVersion;
  const section = dictionary.value;
  loading.value = true;
  listError.value = '';
  try {
    const [active, archived] = await Promise.all([
      request<Entry[]>(section),
      request<Entry[]>(section, '?status=archived'),
    ]);
    if (version === loadVersion) {
      activeEntries.value = active;
      archivedEntries.value = archived;
    }
  } catch (error) {
    if (version === loadVersion) listError.value = errorMessage(error);
  } finally {
    if (version === loadVersion) loading.value = false;
  }
}

function syncSection() {
  dictionary.value = currentDictionary();
}

onMounted(() => window.addEventListener('hashchange', syncSection));
onUnmounted(() => window.removeEventListener('hashchange', syncSection));

watch(dictionary, () => {
  status.value = 'active';
  search.value = '';
  feedback.value = '';
  activeEntries.value = [];
  archivedEntries.value = [];
  void loadEntries();
}, { immediate: true });

function showEditor(entry: Entry | null) {
  editing.value = entry;
  draft.value = entry ? toDraft(entry) : blankDraft();
  dialogError.value = '';
  editorOpen.value = true;
}

function confirmArchive(entry: Entry) {
  dialogError.value = '';
  archiving.value = entry;
}

async function save() {
  if (busy.value) return;
  busy.value = true;
  dialogError.value = '';
  try {
    const id = editing.value?.id;
    await request<Entry>(dictionary.value, id ? `/${id}` : '', {
      method: id ? 'PUT' : 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(toPayload(dictionary.value, draft.value)),
    });
    editorOpen.value = false;
    status.value = 'active';
    search.value = '';
    feedback.value = id ? 'Изменения сохранены.' : 'Запись добавлена.';
    await loadEntries();
  } catch (error) {
    dialogError.value = errorMessage(error);
  } finally {
    busy.value = false;
  }
}

async function archive() {
  if (!archiving.value || busy.value) return;
  busy.value = true;
  dialogError.value = '';
  try {
    await request<void>(dictionary.value, `/${archiving.value.id}`, { method: 'DELETE' });
    archiving.value = null;
    feedback.value = 'Запись перенесена в архив.';
    await loadEntries();
  } catch (error) {
    dialogError.value = errorMessage(error);
  } finally {
    busy.value = false;
  }
}
</script>

<template>
  <div class="workspace">
    <aside class="sidebar">
      <a class="brand" href="#warehouses">
        <span class="brand-mark"><Boxes :size="24" aria-hidden="true" /></span>
        <span>Учёт товаров</span>
      </a>

      <nav class="navigation" aria-label="Справочники">
        <div class="nav-label">Справочники</div>
        <a
          v-for="(section, key) in dictionaries" :key="key" :href="`#${key}`"
          :class="{ 'nav-active': key === dictionary }" :aria-current="key === dictionary ? 'page' : undefined"
        >
          <component :is="section.icon" :size="19" aria-hidden="true" />
          <span>{{ section.title }}</span>
          <ChevronRight class="nav-arrow" :size="15" aria-hidden="true" />
        </a>
      </nav>
    </aside>

    <main>
      <header class="page-header">
        <h1>{{ config.title }}</h1>
        <q-btn unelevated color="primary" no-caps class="primary-button" :disable="Boolean(listError) || loading" @click="showEditor(null)">
          <Plus :size="17" aria-hidden="true" /> {{ config.add }}
        </q-btn>
      </header>

      <div v-if="feedback" class="feedback" role="status">
        {{ feedback }}
        <button type="button" class="icon-button" aria-label="Закрыть уведомление" @click="feedback = ''"><X :size="17" /></button>
      </div>

      <section class="list-panel" :aria-label="config.title">
        <div class="toolbar">
          <div class="tabs" role="group" aria-label="Статус записей">
            <button type="button" :class="{ selected: status === 'active' }" :aria-pressed="status === 'active'" @click="status = 'active'">
              Активные <span class="count">{{ activeEntries.length }}</span>
            </button>
            <button type="button" :class="{ selected: status === 'archived' }" :aria-pressed="status === 'archived'" @click="status = 'archived'">
              Архив <span class="count">{{ archivedEntries.length }}</span>
            </button>
          </div>
          <label class="search">
            <Search :size="17" aria-hidden="true" />
            <input v-model="search" type="search" aria-label="Поиск записей" placeholder="Поиск в списке">
          </label>
        </div>

        <div v-if="listError" class="empty-state" role="alert">
          <CircleAlert :size="28" aria-hidden="true" />
          <p>{{ listError }}</p>
          <q-btn outline color="primary" no-caps label="Повторить" @click="loadEntries" />
        </div>
        <div v-else-if="loading" class="empty-state" role="status">
          <q-spinner color="primary" size="26px" />
          <p>Загрузка записей…</p>
        </div>
        <div v-else-if="visibleEntries.length === 0" class="empty-state">
          <span class="empty-icon">
            <Search v-if="search.trim()" :size="25" aria-hidden="true" />
            <Archive v-else-if="status === 'archived'" :size="25" aria-hidden="true" />
            <component :is="config.icon" v-else :size="25" aria-hidden="true" />
          </span>
          <strong>{{ search.trim() ? 'Ничего не найдено' : status === 'archived' ? 'Архив пуст' : 'Записей пока нет' }}</strong>
          <p v-if="search.trim()">Попробуйте другой запрос.</p>
          <q-btn v-else-if="status === 'active'" flat color="primary" no-caps :label="config.add" @click="showEditor(null)" />
        </div>
        <div v-else class="table-scroll">
          <table>
            <thead>
              <tr>
                <th scope="col">Название</th>
                <th scope="col">{{ config.detail }}</th>
                <th v-if="config.secondary" scope="col">{{ config.secondary }}</th>
                <th scope="col">Комментарий</th>
                <th scope="col" class="actions-heading">{{ status === 'active' ? 'Действия' : 'Удалено' }}</th>
              </tr>
            </thead>
            <tbody>
              <tr v-for="entry in visibleEntries" :key="entry.id">
                <th scope="row">{{ entry.name }}</th>
                <td><span :class="{ tag: dictionary !== 'categories' }">{{ detailFor(dictionary, entry) }}</span></td>
                <td v-if="config.secondary">{{ entry.address || '—' }}</td>
                <td>{{ entry.comment || '—' }}</td>
                <td class="entry-actions">
                  <template v-if="status === 'active'">
                    <button class="icon-button" type="button" :aria-label="`Редактировать: ${entry.name}`" title="Редактировать" @click="showEditor(entry)"><Pencil :size="17" /></button>
                    <button class="icon-button archive-action" type="button" :aria-label="`Удалить: ${entry.name}`" title="Перенести в архив" @click="confirmArchive(entry)"><Archive :size="17" /></button>
                  </template>
                  <span v-else-if="entry.deleted_at">{{ dateFormat.format(new Date(entry.deleted_at)) }}</span>
                </td>
              </tr>
            </tbody>
          </table>
        </div>
      </section>
    </main>
  </div>

  <q-dialog v-model="editorOpen" :persistent="busy" aria-labelledby="editor-title">
    <q-card class="dialog-card">
      <div class="dialog-heading">
        <h2 id="editor-title">{{ editing ? 'Редактировать запись' : config.add }}</h2>
        <button type="button" class="icon-button" aria-label="Закрыть форму" :disabled="busy" @click="editorOpen = false"><X :size="20" /></button>
      </div>
      <q-form class="entry-form" @submit="save">
        <q-input v-model="draft.name" outlined dense autofocus label="Название *" maxlength="100" :rules="[required]" />
        <q-input v-if="dictionary === 'warehouses'" v-model="draft.code" outlined dense label="Код склада *" maxlength="24" :rules="[required]" />
        <q-input v-if="dictionary === 'warehouses'" v-model="draft.address" outlined dense label="Адрес" maxlength="200" />
        <q-input v-if="dictionary === 'units'" v-model="draft.symbol" outlined dense label="Обозначение *" maxlength="16" :rules="[required]" />
        <q-select v-if="dictionary === 'categories'" v-model="draft.parent_id" :options="parentOptions" outlined dense emit-value map-options label="Родительская категория" />
        <q-input v-model="draft.comment" outlined dense autogrow type="textarea" label="Комментарий" maxlength="500" />
        <p v-if="dialogError" class="dialog-error" role="alert">{{ dialogError }}</p>
        <div class="dialog-actions">
          <q-btn flat no-caps label="Отмена" :disable="busy" @click="editorOpen = false" />
          <q-btn unelevated no-caps color="primary" label="Сохранить" type="submit" :loading="busy" />
        </div>
      </q-form>
    </q-card>
  </q-dialog>

  <q-dialog v-model="archiveOpen" :persistent="busy" aria-labelledby="archive-title">
    <q-card class="dialog-card confirmation">
      <div class="dialog-heading"><h2 id="archive-title">Перенести в архив?</h2></div>
      <p class="confirmation-text">Запись «{{ archiving?.name }}» будет доступна на вкладке «Архив».</p>
      <p v-if="dialogError" class="dialog-error" role="alert">{{ dialogError }}</p>
      <div class="dialog-actions">
        <q-btn flat no-caps label="Отмена" :disable="busy" @click="archiveOpen = false" />
        <q-btn unelevated no-caps color="negative" label="В архив" :loading="busy" @click="archive" />
      </div>
    </q-card>
  </q-dialog>
</template>
