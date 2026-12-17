<template>
  <q-layout view="lHh Lpr lFf" class="app-shell" :class="{ 'phone-login': phoneLayout }">
    <div
      v-if="!phoneLayout"
      class="titlebar login-bar"
      @mousedown="startWindowDrag"
      @dblclick="toggleWindowMaximize"
    >
      <WindowControls />
    </div>

    <q-page-container>
      <q-page class="login-page">
        <main class="login-layout">
          <section class="login-panel" aria-labelledby="login-heading">
            <h1 id="login-heading">{{ waiting ? 'Подтверди вход' : 'Вход в Aureon' }}</h1>
          <template v-if="!waiting">
            <p class="dim t-13 login-lead">
              {{ phoneLayout ? 'Получи код, открой Яндекс и подтверди вход.' : 'Войди с Яндекс ID, чтобы слушать Мою волну и треки из своей коллекции.' }}
            </p>

            <button
              type="button"
              class="login-primary"
              :disabled="auth.loading || starting"
              @click="loginAuto"
            >
              <q-spinner v-if="auth.loading || starting" size="16px" />
              <span v-else>Войти через Яндекс</span>
            </button>
          </template>

          <div v-else class="login-waiting">
            <p class="dim t-13 login-wait-lead">
              Введи этот код на странице входа Яндекса.
            </p>
            <div class="login-code-row">
              <div class="login-code">{{ userCode }}</div>
              <button
                type="button"
                class="login-copy"
                :title="copied ? 'Скопировано' : 'Скопировать код'"
                @click="copyCode"
              >
                <Icon :name="copied ? 'check' : 'copy'" :size="18" />
              </button>
            </div>
            <div class="login-wait-row">
              <q-spinner size="14px" />
              <span class="t-12 dim">Ждём подтверждения…</span>
              <button type="button" class="login-link" @click="cancelAuto">
                Отмена
              </button>
            </div>
            <button class="login-primary" type="button" @click="openVerification">
              Открыть Яндекс
            </button>
            <p v-if="!phoneLayout" class="faint t-11 login-url">
              Если браузер не открылся, зайди вручную на {{ verifyUrl }}
            </p>
          </div>

          <div v-if="autoError" role="alert" class="t-12 login-error">{{ autoError }}</div>

          <button type="button" class="login-toggle" :aria-expanded="manual" @click="manual = !manual">
            <Icon name="key" :size="14" />
            <span>Ввести токен вручную</span>
            <Icon
              name="chevronDown"
              :size="14"
              class="login-toggle-chev"
              :class="{ open: manual }"
            />
          </button>

          <div v-if="manual" class="login-manual">
            <div class="field login-field">
              <input
                v-model="raw" aria-label="Токен Яндекс Музыки" autocomplete="off" spellcheck="false"
                :type="reveal ? 'text' : 'password'"
                placeholder="Токен y0_Ag… или ссылка с access_token"
                @keyup.enter="submitManual"
              />
              <button
                type="button"
                class="login-link"
                @click="reveal = !reveal"
              >
                {{ reveal ? "Скрыть" : "Показать" }}
              </button>
            </div>
            <button
              type="button"
              class="btn full-width q-mt-sm"
              :disabled="starting || auth.loading || !raw.trim()"
              @click="submitManual"
            >
              <span>Войти с токеном</span>
            </button>
            <p class="faint t-11 login-hint">
              Токен можно взять из адресной строки после входа - вставь целиком,
              нужная часть извлечётся сама.
            </p>
          </div>

          <div v-if="auth.error" role="alert" class="t-12 login-error">{{ auth.error }}</div>

          <div class="sep login-sep" />

          <div class="faint t-11">
            Токен остаётся на этом устройстве и нужен только для запросов к Яндекс Музыке.
          </div>
          </section>
        </main>
      </q-page>
    </q-page-container>
  </q-layout>
</template>

<script setup lang="ts">
import Icon from "@/components/Icon.vue";
import { api } from '@/api/client';
import { phoneLayout } from '@/lib/phoneLayout';
import WindowControls from "@/components/WindowControls.vue";
import { startWindowDrag, toggleWindowMaximize } from "@/lib/window";
import { onBeforeUnmount, ref } from "vue";
import { useRouter } from "vue-router";
import { useAuthStore } from "@/stores/auth";
import type { UnlistenFn } from "@tauri-apps/api/event";

type DeviceInfo = { user_code: string; verification_url: string };

const router = useRouter();
const auth = useAuthStore();

const starting = ref(false);
const raw = ref("");
const reveal = ref(false);
const manual = ref(false);
const waiting = ref(false);
const autoError = ref("");
const userCode = ref("");
const verifyUrl = ref("");
const copied = ref(false);
let unlisteners: UnlistenFn[] = [];

function extractToken(value: string): string {
  const s = value.trim();
  const match = s.match(/access_token=([^&#\s]+)/i);
  if (match?.[1]) return decodeURIComponent(match[1]);
  return s;
}

async function finish(token: string): Promise<void> {
  const clean = extractToken(token);
  if (!clean) return;
  const ok = await auth.login(clean);
  if (ok) void router.replace("/");
}

async function stopWaiting(): Promise<void> {
  waiting.value = false;
  userCode.value = "";
  copied.value = false;
  for (const off of unlisteners) off();
  unlisteners = [];
}

async function loginAuto(): Promise<void> {
  if (starting.value || waiting.value) return;
  starting.value = true;
  autoError.value = "";
  try {
    const [{ invoke }, { listen }] = await Promise.all([
      import("@tauri-apps/api/core"),
      import("@tauri-apps/api/event"),
    ]);
    unlisteners.push(
      await listen<string>("oauth-token", async (event) => {
        await stopWaiting();
        await finish(event.payload);
      }),
    );
    unlisteners.push(
      await listen<string>("oauth-error", async (event) => {
        await stopWaiting();
        autoError.value = event.payload || "Вход не завершён. Попробуй снова.";
      }),
    );
    const info = await invoke<DeviceInfo>("oauth_device_start");
    userCode.value = info.user_code;
    verifyUrl.value = info.verification_url;
    waiting.value = true;
  } catch {
    await stopWaiting();
    autoError.value = "Не удалось начать вход. Введи токен вручную ниже.";
    manual.value = true;
  } finally {
    starting.value = false;
  }
}

async function cancelAuto(): Promise<void> {
  await stopWaiting();
  try {
    const { invoke } = await import("@tauri-apps/api/core");
    await invoke("oauth_cancel");
  } catch {}
}

async function openVerification() {
  try {
    await api.openExternal(verifyUrl.value);
    autoError.value = '';
  } catch {
    autoError.value = 'Открой страницу входа вручную: ' + verifyUrl.value;
  }
}

async function submitManual(): Promise<void> {
  if (!raw.value.trim()) return;
  await finish(raw.value);
}

async function copyCode(): Promise<void> {
  if (!userCode.value) return;
  try {
    await navigator.clipboard.writeText(userCode.value);
    copied.value = true;
    window.setTimeout(() => (copied.value = false), 1500);
  } catch {}
}

onBeforeUnmount(() => {
  void stopWaiting();
});
</script>

<style scoped>

.login-bar {
  position: absolute;
  inset: 0 0 auto;
  z-index: 1;
  justify-content: flex-end;
  --fg: #fff;
  --fg-dim: #f5eff8;
  --hover: #ffffff1c;
  background: linear-gradient(#100b2375, transparent);
}
.login-page {
  display: grid;
  align-items: center;
  padding: clamp(52px, 7vh, 84px) clamp(24px, 6vw, 94px) clamp(20px, 5vh, 64px);
  background: #251c30 url('/login-mountain.png') center / cover no-repeat;
}
.login-layout { display: flex; justify-content: flex-end; width: 100%; }
.login-panel {
  --fg: #fff;
  --fg-dim: #f2eaf1;
  --fg-faint: #d7ced9;
  --bg: #211c26;
  --surface: #201a29;
  --line: #ffffff25;
  --surface-2: #322b38;
  width: min(100%, 388px);
  padding: clamp(24px, 2.7vw, 36px);
  color: var(--fg);
  background: #28212d;
  border: 1px solid #ffffff45;
  border-radius: 28px;
  box-shadow: inset 0 1px 1px #ffffff50, inset 0 -1px 1px #ffffff18, 0 18px 60px #10091444;
}
@supports (backdrop-filter: blur(1px)) {
  .login-panel {
    backdrop-filter: blur(24px) saturate(135%);
    background: linear-gradient(140deg, #49334ca8, #100f1bc4 75%);
  }
}
.login-panel h1 { margin: 0; font: 710 clamp(28px, 3vw, 38px)/1.1 var(--font-creative); letter-spacing: -.048em; text-wrap: balance; }
@media (max-width: 700px) {
  .login-page { align-items: end; padding: 24px 16px; background-position: 38% center; }
  .login-layout { justify-content: center; }
}
@media (prefers-reduced-transparency: reduce), (forced-colors: active) {
  .login-panel { backdrop-filter: none; background: var(--bg); }
}
.login-lead {
  margin: 14px 0 24px;
  text-wrap: pretty;
  line-height: 1.5;
}

.login-primary {
  display: flex;
  width: 100%;
  height: 44px;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border: 0;
  border-radius: 24px;
  background: var(--fg);
  color: var(--bg);
  font-size: 14px;
  font-weight: 600;
  cursor: pointer;
  transition:
    filter 0.12s ease,
    opacity 0.12s ease;
}

.login-primary:hover {
  filter: brightness(.93);
}

.login-primary:active { opacity: .8; }
@media (prefers-reduced-motion: no-preference) {
  .login-panel { animation: login-rise .38s var(--ui-ease) both; }
  @keyframes login-rise { from { opacity: 0; transform: translateY(12px); } }
}
@media (max-height: 560px) {
  .login-panel { padding: 22px; }
  .login-page { padding-block: 46px 16px; }
}
.login-primary:disabled {
  cursor: default;
  opacity: 0.6;
}

.login-waiting {
  margin: 18px 0 4px;
}

.login-wait-lead {
  margin: 0 0 12px;
  line-height: 1.5;
}

.login-code-row {
  display: flex;
  gap: 8px;
}

.login-code {
  display: flex;
  flex: 1;
  height: 52px;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--fg);
  font-size: 26px;
  font-weight: 600;
  letter-spacing: 4px;
  font-variant-numeric: tabular-nums;
}

.login-copy {
  display: grid;
  width: 52px;
  height: 52px;
  flex: none;
  place-items: center;
  border: 0;
  border-radius: 12px;
  background: var(--surface-2);
  color: var(--fg-dim);
  cursor: pointer;
  transition:
    background 0.12s ease,
    color 0.12s ease;
}

.login-copy:hover {
  background: var(--hover);
  color: var(--fg);
}

.login-wait-row {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-top: 14px;
}

.login-url {
  margin: 12px 2px 0;
  line-height: 1.45;
  word-break: break-all;
}

.login-toggle {
  display: flex;
  width: 100%;
  align-items: center;
  gap: 8px;
  margin-top: 16px;
  padding: 0;
  border: 0;
  background: none;
  color: var(--fg-dim);
  font-size: 12.5px;
  cursor: pointer;
  transition: color 0.12s ease;
}

.login-toggle:hover {
  color: var(--fg);
}

.login-toggle-chev {
  margin-left: auto;
  transition: transform 0.16s ease;
}

.login-toggle-chev.open {
  transform: rotate(180deg);
}

.login-manual {
  margin-top: 12px;
}

.login-field {
  display: flex;
  align-items: center;
  gap: 8px;
}

.login-link {
  flex: none;
  padding: 0 2px;
  border: 0;
  background: none;
  color: var(--fg-faint);
  font-size: 11.5px;
  cursor: pointer;
  transition: color 0.12s ease;
}

.login-link:hover {
  color: var(--fg);
}

.login-hint {
  margin: 10px 2px 0;
  line-height: 1.45;
}

.login-error {
  margin-top: 10px;
  color: #f87171;
}

.login-sep {
  margin: 20px 0 14px;
}
</style>
