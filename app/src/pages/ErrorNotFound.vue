<template>
  <q-layout view="lHh Lpr lFf" class="app-shell">
    <div v-if="!phoneLayout" class="titlebar lost-bar" @mousedown="startWindowDrag" @dblclick="toggleWindowMaximize">
      <WindowControls />
    </div>
    <q-page-container>
      <q-page class="lost-page">
        <main>
          <img src="/icons/aureon-256.png" width="68" height="68" alt="Aureon" />
          <h1 class="h1">Страница не найдена</h1>
          <p class="dim">Проверь ссылку или вернись к музыке.</p>
          <RouterLink to="/" replace class="btn-solid">На главную</RouterLink>
        </main>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import WindowControls from '@/components/WindowControls.vue';
import { phoneLayout } from '@/lib/phoneLayout';
import { startWindowDrag, toggleWindowMaximize } from '@/lib/window';
</script>

<style scoped>
.lost-bar { position: absolute; inset: 0 0 auto; z-index: 1; justify-content: end; }
.lost-page { display: grid; place-items: center; text-align: center; padding: 48px 16px; }
h1 { margin: 12px 0; }
p { margin: 0 0 24px; }
a { text-decoration: none; border-radius: 20px; height: 38px; }
</style>
