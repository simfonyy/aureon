<template>
  <div class="settings-page" @keydown.esc.stop="dismiss">
    <div class="settings-workspace" :class="{ 'is-browsing': browsing }">
      <button v-if="browsing" class="settings-backdrop" type="button" tabindex="-1" aria-label="Закрыть меню" @click="dismiss" />
      <aside class="settings-nav" aria-label="Разделы настроек">
        <div class="settings-nav-head">
          <h1 class="settings-nav-title">Настройки</h1>
          <button ref="opener" type="button" class="settings-trigger" aria-controls="preferences-list"
            :aria-expanded="browsing" @click="toggleMenu">
            <Icon name="settings" :size="17" />
            <span>Настройки</span>
            <Icon name="chevronDown" :size="13" />
          </button>
          <div class="settings-search" role="search">
            <Icon name="search" :size="16" />
            <input ref="search" v-model="query" type="text" autocomplete="off" spellcheck="false"
              aria-label="Поиск по настройкам" placeholder="Найти настройку"
              @keydown.esc.stop="clearSearch" @keydown.enter.prevent="selectFirst"
              @keydown.down.prevent="enterList" />
            <button v-if="query" class="settings-search-clear" type="button" aria-label="Очистить поиск" @click="clearSearch">
              <Icon name="close" :size="14" />
            </button>
          </div>
        </div>
        <div class="settings-directory">
          <nav id="preferences-list" ref="navList" class="settings-nav-list" aria-label="Настройки"
            @keydown.down.prevent="step(1)" @keydown.up.prevent="step(-1)">
            <template v-if="query.trim()">
              <button v-for="result in results" :key="result.id" class="settings-nav-item hits" type="button"
                :title="[result.label, ...result.hits].join(' · ')" @click="select(result.id, result.hits)">
                <Icon :name="result.group.icon" :size="17" />
                <span class="settings-nav-text">
                  <span>{{ result.hits[0] || result.label }}</span>
                  <small>{{ result.group.label }}{{ result.group.tabs.length > 1 && result.group.label !== result.label ? ' / ' + result.label : '' }}</small>
                </span>
              </button>
              <p v-if="!results.length" class="settings-nav-empty" role="status">Ничего не найдено</p>
            </template>
            <template v-else>
              <button v-for="group in catalog.groups" :key="group.label" class="settings-nav-item" type="button"
                :class="{ on: current.group === group }" :aria-current="current.group === group ? 'page' : undefined"
                @click="select(group.tabs[0].id)">
                <Icon :name="group.icon" :size="18" />
                <span>{{ group.label }}</span>
              </button>
            </template>
          </nav>
          <button class="settings-restore" type="button" @click="reset">
            <Icon name="reset" :size="16" />Сбросить всё
          </button>
        </div>
      </aside>
      <div ref="scrollRoot" class="settings-scroll" :inert="compact && browsing" @pointerdown="closeSearch">
        <div class="settings-content">
          <header v-if="current.page !== 'about'" class="settings-header">
            <h2>{{ current.group.label }}</h2>
            <BackgroundChoices v-if="current.page === 'backgrounds'" />
            <nav v-else-if="current.group.tabs.length > 1" class="settings-tabs" :aria-label="current.group.label">
              <button v-for="tab in current.group.tabs" :key="tab.id" type="button"
                :aria-current="current.page === tab.id ? 'page' : undefined" @click="select(tab.id)">
                {{ tab.label }}
              </button>
            </nav>
          </header>
          <component :is="components[current.page]" :key="current.page" @vue:mounted="revealMatch" />
        </div>
      </div>
    </div>
  </div>
</template>

<script setup lang="ts">
import { computed, defineAsyncComponent, nextTick, onBeforeUnmount, onMounted, ref, watch } from "vue";
import { useRoute, useRouter } from "vue-router";
import { Notify } from "quasar";
import { askConfirm } from "@/lib/dialogs";
import Icon from "@/components/Icon.vue";
import BackgroundSection from "@/components/settings/sections/BackgroundSection.vue";
import BackgroundChoices from "@/components/background/BackgroundChoices.vue";
import { settingsCatalog, normalizeSetting, type SectionId } from "@/lib/settings-catalog";
import { phoneLayout } from '@/lib/phoneLayout';
import { useEqualizerStore } from "@/stores/equalizer";
import { usePlayerStore } from "@/stores/player/index";
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();
const equalizer = useEqualizerStore();
const player = usePlayerStore();

const scrollRoot = ref<HTMLElement | null>(null);
const query = ref("");
const search = ref<HTMLInputElement | null>(null);
const navList = ref<HTMLElement | null>(null);

const components = {
  audio: defineAsyncComponent(() => import("@/components/settings/sections/AudioToolsSection.vue")),
  local: defineAsyncComponent(() => import("@/components/settings/sections/LocalLibrarySection.vue")),
  listenbrainz: defineAsyncComponent(() => import("@/components/settings/sections/ListenBrainzSection.vue")),
  backgrounds: BackgroundSection,
  theme: defineAsyncComponent(() => import("@/components/settings/sections/AppearanceSection.vue")),
  layout: defineAsyncComponent(() => import("@/components/settings/sections/LayoutSection.vue")),
  behavior: defineAsyncComponent(() => import("@/components/settings/sections/BehaviorSection.vue")),
  player: defineAsyncComponent(() => import("@/components/settings/sections/PlayerSection.vue")),
  mini: defineAsyncComponent(() => import("@/components/settings/sections/MiniPlayerSection.vue")),
  equalizer: defineAsyncComponent(() => import("@/components/settings/sections/EqualizerSection.vue")),
  lyrics: defineAsyncComponent(() => import("@/components/settings/sections/LyricsSection.vue")),
  playlists: defineAsyncComponent(() => import("@/components/settings/sections/PlaylistToolsSection.vue")),
  downloads: defineAsyncComponent(() => import("@/components/settings/sections/DownloadsSection.vue")),
  cache: defineAsyncComponent(() => import("@/components/settings/sections/CacheSection.vue")),
  together: defineAsyncComponent(() => import("@/components/settings/sections/TogetherSection.vue")),
  genius: defineAsyncComponent(() => import("@/components/settings/sections/GeniusSection.vue")),
  discord: defineAsyncComponent(() => import("@/components/settings/sections/DiscordSection.vue")),
  hotkeys: defineAsyncComponent(() => import("@/components/settings/sections/HotkeysSection.vue")),
  about: defineAsyncComponent(() => import("@/components/settings/sections/AboutSection.vue")),
};

const route = useRoute();
const router = useRouter();
const catalog = settingsCatalog(phoneLayout);
const defaultSection = catalog.groups[0].tabs[0].id;
const current = computed(() => catalog.resolve(route.query.section));
const results = computed(() => catalog.search(query.value));
const browsing = computed(() => expanded.value || !!query.value.trim());
const expanded = ref(false);
const compact = ref(false);
const opener = ref<HTMLButtonElement | null>(null);
let waiting = true;
let pending: string[] = [];
let observer: ResizeObserver | undefined;
let highlight: HTMLElement | null = null;

onMounted(() => {
  observer = new ResizeObserver(() => {
    compact.value = !!opener.value?.offsetWidth;
    if (!compact.value) expanded.value = false;
  });
  if (opener.value) observer.observe(opener.value);
  document.addEventListener("keydown", findSetting);
  void nextTick(showActiveSection);
});

onBeforeUnmount(() => {
  observer?.disconnect();
  document.removeEventListener("keydown", findSetting);
});

function findSetting(event: KeyboardEvent) {
  if (event.defaultPrevented || !(event.ctrlKey || event.metaKey) || event.altKey || event.shiftKey || event.code !== "KeyF") return;
  if (player.fullscreen || player.showLyrics || document.querySelector('[role="dialog"]')) return;
  event.preventDefault();
  search.value?.focus();
  search.value?.select();
}

function showActiveSection() {
  navList.value?.querySelector(".on")?.scrollIntoView({ block: "nearest", inline: "nearest" });
}

function closeSearch() {
  query.value = "";
  expanded.value = false;
}

function clearSearch() {
  if (!query.value) return dismiss();
  closeSearch();
  search.value?.focus();
}

function dismiss() {
  const wasOpen = browsing.value;
  closeSearch();
  if (compact.value && wasOpen) opener.value?.focus();
  else search.value?.blur();
}

function toggleMenu() {
  if (browsing.value) return dismiss();
  expanded.value = true;
  void nextTick(showActiveSection);
}

async function enterList() {
  if (compact.value) expanded.value = true;
  await nextTick();
  navList.value?.querySelector("button")?.focus();
}

function step(direction: number) {
  const buttons = Array.from(navList.value?.querySelectorAll("button") ?? []);
  const index = buttons.findIndex(button => button === document.activeElement);
  if (index === 0 && direction < 0) search.value?.focus();
  else buttons[index + direction]?.focus();
}

function selectFirst() {
  const first = results.value[0];
  if (first) select(first.id, first.hits);
}

function clearHighlight() {
  highlight?.removeAttribute("data-search-hit");
  highlight = null;
}

function revealMatch() {
  const root = scrollRoot.value;
  if (!waiting || !root || !root.querySelector(".settings-content > section")) return;
  waiting = false;
  const item = current.value;
  const anchor = item.id !== item.page ? root.querySelector<HTMLElement>("#settings-" + item.id) : null;
  let target = anchor;
  if (pending.length) {
    const labels = Array.from((anchor || root).querySelectorAll<HTMLElement>(
      ".setting-copy b, h3, .color-field span, .preset-label, .settings-reset-button, .settings-choice button, summary, [data-setting]",
    ));
    for (const hit of pending) {
      const element = labels.find(label => normalizeSetting(label.dataset.setting || label.textContent || "") === normalizeSetting(hit));
      if (element) {
        target = element.closest<HTMLElement>(".setting-row, .color-field, button") ?? element;
        break;
      }
    }
  }
  pending = [];
  clearHighlight();
  if (!target) return;
  const fold = target.closest("details");
  if (fold) fold.open = true;
  target.scrollIntoView({ block: anchor === target ? "nearest" : "center", inline: "nearest" });
  highlight = target;
  target.setAttribute("data-search-hit", "");
}

function switchPage() {
  waiting = true;
  clearHighlight();
  scrollRoot.value?.scrollTo({ top: 0 });
  void nextTick(() => {
    showActiveSection();
    revealMatch();
  });
}

watch(query, value => {
  if (value) clearHighlight();
  if (!value.trim()) showActiveSection();
  else navList.value?.scrollTo({ top: 0 });
}, { flush: "post" });

watch(current, switchPage);

function select(id: SectionId, hits: string[] = []) {
  pending = hits;
  closeSearch();
  if (compact.value && navList.value?.contains(document.activeElement)) opener.value?.focus();
  if (current.value.id === id) switchPage();
  else void router.replace({ path: route.path, query: { ...route.query, section: id } });
}

async function reset() {
  closeSearch();
  const ok = await askConfirm({
    title: "Сбросить все настройки?",
    message: "Настройки Aureon вернутся к значениям по умолчанию. Авторизация и кеш останутся на месте.",
    okLabel: "Сбросить",
    danger: true,
  });
  if (!ok) return;
  ui.reset();
  equalizer.reset();
  equalizer.toggle(false);
  void player.syncPresence(true);
  query.value = "";
  select(defaultSection);
  Notify.create({ message: "Настройки сброшены" });
}
</script>
