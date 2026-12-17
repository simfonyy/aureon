<template>
  <section id="settings-listenbrainz" class="settings-group">
    <div class="settings-subgroup-head"><h3>История ListenBrainz</h3></div>
    <template v-if="!lb.userName">
      <form class="lb-connect" @submit.prevent="connect">
        <label class="setting-row setting-field-row">
          <span class="setting-copy">
            <b>Токен</b>
            <span>Скопируй токен из настроек своего аккаунта ListenBrainz.</span>
          </span>
          <input v-model="token" type="password" autocomplete="off" placeholder="Вставь токен" spellcheck="false" maxlength="128" />
        </label>
        <div class="lb-actions">
          <button class="settings-reset-button" type="button" @click="openSettings">Открыть ListenBrainz</button>
          <button class="btn-solid" type="submit" :disabled="lb.busy || !token.trim()">Подключить</button>
        </div>
      </form>
    </template>
    <template v-else>
      <div class="setting-row">
        <div class="setting-copy"><b>Аккаунт</b><span>{{ lb.userName }}</span></div>
        <button class="settings-reset-button danger" type="button" :disabled="lb.busy" @click="lb.disconnect">Отключить аккаунт</button>
      </div>
      <SettingToggle :model-value="lb.enabled" :disabled="lb.busy" label="Отправлять прослушивания"
        description="В ListenBrainz попадут названия треков, исполнители и время новых прослушиваний. Прежняя история останется в Aureon."
        @update:model-value="lb.toggle($event)" />
      <div class="lb-actions">
        <button class="settings-reset-button" type="button" :disabled="lb.busy" @click="lb.history">История из ListenBrainz</button>
      </div>
      <ol v-if="lb.recent.length" class="lb-list">
        <li v-for="(item, i) in lb.recent" :key="item.at + '-' + i">
          <div class="setting-copy"><b>{{ item.title }}</b><span>{{ item.artist }}</span></div>
          <time>{{ new Date(item.at).toLocaleDateString() }}</time>
        </li>
      </ol>
    </template>
    <p v-if="lb.error" role="alert">{{ lb.error }}</p>
  </section>
</template>

<script setup lang="ts">
import { onMounted, ref } from "vue";
import { invoke } from "@tauri-apps/api/core";
import { useListenBrainzStore } from "@/stores/listenbrainz";
import SettingToggle from "../SettingToggle.vue";

const lb = useListenBrainzStore();
const token = ref("");
onMounted(() => void lb.init());

async function connect() {
  if (!lb.busy && token.value.trim() && await lb.connect(token.value.trim())) token.value = "";
}

function openSettings() {
  void invoke("open_external", { url: "https://listenbrainz.org/settings/" });
}
</script>

<style scoped>
.lb-actions { display: flex; gap: 10px; flex-wrap: wrap; justify-content: flex-end; }
.lb-list { padding: 0; list-style: none; margin: 16px 0; }
.lb-list li { display: flex; justify-content: space-between; gap: 12px; padding: 12px 0; border-bottom: 1px solid var(--line); }
.lb-list time { font-size: 12px; color: var(--fg-dim); }
[role="alert"] { color: var(--fg); margin-top: 20px; overflow-wrap: anywhere; }
</style>
