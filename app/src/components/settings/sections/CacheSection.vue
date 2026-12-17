<template>
  <section id="settings-cache" class="settings-group settings-subgroup">
    <div class="settings-subgroup-head"><h3>Кеш</h3></div>

    <SettingToggle
      :model-value="ui.settings.cacheEnabled"
      label="Кешировать данные"
      description="Сохранять плейлисты, треки и тексты песен для быстрой загрузки."
      @update:model-value="ui.set('cacheEnabled', $event)"
    />

    <div class="setting-row">
      <div class="setting-copy">
        <b>Занято</b><span>{{ size.toLocaleString("ru-RU") }} КБ</span>
      </div>
      <button type="button" class="settings-reset-button" @click="clear">Очистить кеш</button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { ref } from "vue";
import { Notify } from "quasar";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import { cacheSizeKb, clearCache } from "@/lib/cache";
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();
const size = ref(cacheSizeKb());

function clear() {
  clearCache();
  size.value = cacheSizeKb();
  Notify.create({ message: "Кеш очищен" });
}
</script>
