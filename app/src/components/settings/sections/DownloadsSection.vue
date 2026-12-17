<template>
  <section id="settings-downloads" class="settings-group">
    <div class="settings-subgroup">
      <div class="settings-subgroup-head"><h3>Загрузки</h3></div>
      <label class="setting-row setting-field-row">
        <span class="setting-copy">
          <b>Папка для загрузок</b>
          <span>По умолчанию {{ defaultDir || "Музыка/Aureon" }}</span>
        </span>
        <input
          :value="ui.settings.downloadDir"
          type="text"
          spellcheck="false"
          :placeholder="defaultDir"
          @change="setDir"
        />
      </label>

      <div class="setting-row">
        <div class="setting-copy">
          <b>Скачано</b>
          <span>{{ info }}</span>
        </div>
        <div class="discord-actions">
          <button class="settings-reset-button" type="button" @click="refresh">
            Обновить
          </button>
          <button class="settings-reset-button" type="button" @click="useDefault">
            Папка по умолчанию
          </button>
        </div>
      </div>

      <SettingToggle
        :model-value="ui.settings.preferLocalFiles"
        label="Сначала искать скачанный файл"
        description="Воспроизводить сохранённую копию вместо загрузки из сети."
        @update:model-value="ui.set('preferLocalFiles', $event)"
      />
    </div>
    <LocalLibrarySection />
    <CacheSection />
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { api } from "@/api/client";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { useUiStore } from "@/stores/ui";
import CacheSection from "./CacheSection.vue";
import LocalLibrarySection from "./LocalLibrarySection.vue";

const ui = useUiStore();
const defaultDir = ref("");
const info = ref("Считаем…");

function setDir(event: Event) {
  const value = (event.target as HTMLInputElement).value.trim();
  ui.set("downloadDir", value);
  void refresh();
}

function useDefault() {
  ui.set("downloadDir", "");
  void refresh();
}

let latestRequest = 0;
async function refresh() {
  const request = ++latestRequest;
  try {
    const [count, mb] = await api.downloadsInfo(
      ui.settings.downloadDir || null,
    );
    if (request !== latestRequest) return;
    info.value = count ? `${count} файлов, ${mb} МБ` : "Пока ничего не скачано";
  } catch {
    if (request === latestRequest) info.value = "Папка недоступна";
  }
}

onMounted(async () => {
  defaultDir.value = await api.defaultDownloadDir().catch(() => "");
  void refresh();
});
</script>
