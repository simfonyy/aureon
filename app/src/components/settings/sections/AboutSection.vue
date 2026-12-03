<template>
  <section id="settings-about" class="about" aria-labelledby="about-title">
    <header class="about-header">
      <div>
        <h2 id="about-title">Aureon</h2>
        <p>Неофициальный плеер для Яндекс Музыки</p>
        <span class="about-version">Версия {{ appVersion }}</span>
      </div>
      <img src="/icons/aureon-256.png" alt="" width="112" height="112" />
    </header>

    <nav class="about-links" aria-label="Проект на GitHub">
      <a v-for="link in links" :key="link.url" :href="link.url" target="_blank" rel="noopener noreferrer" @click="openLink">
        <Icon :name="link.icon" :size="16" />{{ link.label }}
      </a>
    </nav>

    <section v-if="!phoneLayout" class="about-section" aria-labelledby="about-updates">
      <h3 id="about-updates">Обновления</h3>
      <div class="about-section-body">
        <div class="about-check">
          <button type="button" class="settings-reset-button" :disabled="updates.checking || updates.downloading"
            @click="updates.check('manual')">{{ updates.checking ? 'Идёт проверка…' : 'Проверить обновления' }}</button>
          <span role="status">{{ updateStatus }}</span>
        </div>
        <SettingToggle v-if="$q.platform.is.win" label="Устанавливать при запуске"
          description="Aureon сам скачает и установит новую версию."
          :model-value="updates.automatic" :disabled="updates.downloading" @update:model-value="updates.setAutomatic" />
      </div>
    </section>

    <section class="about-section" aria-labelledby="about-people">
      <h3 id="about-people">Авторы</h3>
      <dl class="about-people">
        <div><dt>Aureon</dt><dd><a href="https://github.com/simfonyy" target="_blank" rel="noopener noreferrer" @click="openLink">nightlezz <span>(simfonyy)</span></a></dd></div>
        <div><dt><a href="https://github.com/aeviww/yandex-music-client" target="_blank" rel="noopener noreferrer" @click="openLink">Mashiro</a><span> · основа плеера</span></dt><dd><a href="https://github.com/aeviww" target="_blank" rel="noopener noreferrer" @click="openLink">elytrya <span>(aeviww)</span></a></dd></div>
      </dl>
    </section>

    <details class="about-credits">
      <summary>Используемые проекты <Icon name="chevronDown" :size="16" /></summary>
      <ul>
        <li v-for="item in credits" :key="item.url">
          <a :href="item.url" target="_blank" rel="noopener noreferrer" @click="openLink">{{ item.name }}</a>
          <span>{{ item.desc }}</span>
        </li>
      </ul>
    </details>

    <footer>
      <a href="https://www.gnu.org/licenses/gpl-3.0.html" target="_blank" rel="noopener noreferrer" @click="openLink">GPL-3.0-or-later</a>
      <a :href="repository + '/blob/main/docs/NOTICE'" target="_blank" rel="noopener noreferrer" @click="openLink">Авторские права</a>
    </footer>
  </section>
</template>

<script setup lang="ts">
import { computed, onMounted, ref } from 'vue';
import { Notify } from 'quasar';
import { getVersion } from '@tauri-apps/api/app';
import { isTauri } from '@tauri-apps/api/core';
import { version } from '../../../../package.json';
import { api } from '@/api/client';
import Icon from '@/components/Icon.vue';
import SettingToggle from '@/components/settings/SettingToggle.vue';
import { phoneLayout } from '@/lib/phoneLayout';
import { useUpdatesStore } from '@/stores/updates';

const appVersion = ref(version);
const updates = useUpdatesStore();
const repository = 'https://github.com/simfonyy/aureon';
const links = [
  { label: 'Исходный код', icon: 'github', url: repository },
  { label: 'Все релизы', icon: 'download', url: repository + '/releases' },
  { label: 'Сообщить о баге', icon: 'info', url: repository + '/issues/new/choose' },
];
const credits = [
  { name: 'MarshalX/yandex-music-api', desc: 'Описание API Яндекс Музыки', url: 'https://github.com/MarshalX/yandex-music-api' },
  { name: 'vyfor/yandex-music-rs', desc: 'Схемы ответов API', url: 'https://github.com/vyfor/yandex-music-rs' },
  { name: 'FckCensor', desc: 'Замена цензурированных версий', url: 'https://github.com/Hazzz895/FckCensor' },
  { name: 'FckCensorData', desc: 'База треков без цензуры', url: 'https://github.com/Hazzz895/FckCensorData' },
  { name: 'Slopless', desc: 'Данные об AI-музыке', url: 'https://github.com/alexeyfv/slopless' },
  { name: 'LRCLIB', desc: 'Тексты с синхронизацией', url: 'https://lrclib.net' },
  { name: 'Genius', desc: 'Тексты, разборы и участники записи', url: 'https://genius.com' },
];
const updateStatus = computed(() => {
  if (updates.error) return updates.error;
  if (updates.downloading) return `Загрузка: ${updates.progress}%`;
  if (updates.checking) return '';
  if (updates.release) return `Доступна версия ${updates.release.version}`;
  return updates.checked ? 'Более новой версии в релизах нет.' : '';
});

onMounted(async () => {
  if (isTauri()) appVersion.value = await getVersion().catch(() => version);
});

async function openLink(event: MouseEvent) {
  if (!isTauri()) return;
  event.preventDefault();
  const url = (event.currentTarget as HTMLAnchorElement).href;
  try {
    await api.openExternal(url);
  } catch {
    Notify.create({ type: 'negative', message: 'Не удалось открыть ссылку в браузере.' });
  }
}
</script>

<style scoped>
.about {
  width: 100%;
  max-width: 780px;
  min-width: 0;
  margin: 0 auto;
  padding: 12px 24px 32px;
  color: var(--fg);
  container-type: inline-size;
  --about-rule: 1px solid var(--line);
  --about-columns: minmax(100px, .52fr) minmax(0, 1.48fr);
}
.about-header { display: flex; justify-content: space-between; align-items: center; gap: 24px; padding: 20px 0 24px; }
.about-header h2 { margin: 0; font-size: calc(52px * var(--text-scale, 1)); letter-spacing: -.04em; font-weight: 700; line-height: 1; }
.about-header p { margin: 10px 0 4px; font-size: 1rem; line-height: 1.4; }
.about-header img { width: min(24%, 112px); height: auto; flex: none; }
.about-version, .about-people span, .about-check > span, .about-credits li > span, footer { color: var(--fg-dim); }
.about-version { font-size: .85rem; font-variant-numeric: tabular-nums; }
.about a { color: inherit; text-decoration: none; }
.about a:hover { text-decoration: underline; text-underline-offset: 3px; }
.about :is(a, button, summary):focus-visible { outline: 2px solid var(--accent); outline-offset: 3px; }
.about-links, footer { display: flex; align-items: center; flex-wrap: wrap; gap: 4px 24px; }
.about-links { padding-bottom: 20px; }
.about-links a { display: inline-flex; align-items: center; gap: 7px; padding: 5px 0; font-weight: 550; }
.about-section { display: grid; grid-template-columns: var(--about-columns); gap: 16px; padding: 20px 0; border-top: var(--about-rule); }
.about h3, .about-credits summary { margin: 0; font-size: 1.05rem; font-weight: 650; line-height: 1.5; }
.about-section-body { min-width: 0; }
.about-check { display: flex; flex-wrap: wrap; align-items: center; gap: 8px 12px; }
.about-check > span { overflow-wrap: anywhere; }
.about-check .settings-reset-button { margin: 0; width: auto; }
.about :deep(.setting-toggle-row) { padding: 13px 0 0; border: 0; margin-top: 4px; }
.about-people, .about-people dd { margin: 0; }
.about-people > div { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px; padding: 3px 0; }
.about-people > div + div { margin-top: 7px; }
.about-people dd { font-weight: 550; }
.about-people span { font-weight: 400; }
.about-credits { border-block: var(--about-rule); }
.about-credits summary { display: flex; justify-content: space-between; align-items: center; gap: 12px; cursor: pointer; padding: 16px 0; list-style: none; }
.about-credits summary::-webkit-details-marker { display: none; }
.about-credits[open] summary .ic { transform: rotate(180deg); }
.about-credits ul { margin: 0; padding: 0 0 14px; list-style: none; }
.about-credits li { display: grid; grid-template-columns: minmax(0, 1fr) minmax(0, 1fr); gap: 8px 16px; padding: 5px 0; overflow-wrap: anywhere; }
footer { padding-top: 16px; font-size: .85rem; }
@container (max-width: 510px) {
  .about-header h2 { font-size: calc(40px * var(--text-scale, 1)); }
  .about-section { grid-template-columns: 1fr; gap: 10px; }
  .about-credits li { grid-template-columns: 1fr; gap: 1px; }
  .about-header { gap: 12px; }
}
@media (max-width: 700px) { .about { padding: 0 8px 24px; } }
</style>
