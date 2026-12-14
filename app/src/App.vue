<script setup lang="ts">
import { onMounted, onUnmounted, ref } from 'vue';
import { Boxes, ChevronRight } from 'lucide-vue-next';
import DictionaryPanel from './DictionaryPanel.vue';
import InventoryPanel from './InventoryPanel.vue';
import { dictionaries } from './dictionaries';
import { sections } from './inventory';
import type { Dictionary } from './dictionaries';
import type { Section } from './inventory';

const groups = [
  { title: 'Справочники', pages: Object.entries(dictionaries) },
  { title: 'Учёт', pages: Object.entries(sections) },
];

function currentPage() {
  const page = location.hash.slice(1);
  if (Object.hasOwn(sections, page)) return { inventory: page as Section };
  return { dictionary: Object.hasOwn(dictionaries, page) ? page as Dictionary : 'warehouses' as const };
}

const page = ref(currentPage());
const syncPage = () => { page.value = currentPage(); };
onMounted(() => window.addEventListener('hashchange', syncPage));
onUnmounted(() => window.removeEventListener('hashchange', syncPage));
</script>

<template>
  <div class="workspace">
    <aside class="sidebar">
      <a class="brand" href="#warehouses">
        <span class="brand-mark"><Boxes :size="24" aria-hidden="true" /></span>
        <span>Учёт продуктов</span>
      </a>

      <nav v-for="group in groups" :key="group.title" class="navigation" :aria-label="group.title">
        <div class="nav-label">{{ group.title }}</div>
        <a
          v-for="[key, item] in group.pages" :key="key" :href="`#${key}`"
          :class="{ 'nav-active': (page.dictionary ?? page.inventory) === key }"
          :aria-current="(page.dictionary ?? page.inventory) === key ? 'page' : undefined"
        >
          <component :is="item.icon" :size="19" aria-hidden="true" />
          <span>{{ item.title }}</span>
          <ChevronRight class="nav-arrow" :size="15" aria-hidden="true" />
        </a>
      </nav>
    </aside>

    <DictionaryPanel v-if="page.dictionary" :key="page.dictionary" :dictionary="page.dictionary" />
    <InventoryPanel v-else-if="page.inventory" :key="page.inventory" :section="page.inventory" />
  </div>
</template>
