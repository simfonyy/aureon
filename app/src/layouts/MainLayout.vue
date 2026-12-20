<template>
  <q-layout
    view="hHh lpR fFf"
    class="app-shell"
    :class="{ 'phone-shell': phoneLayout, 'queue-open': !phoneLayout && rightPanel, 'lyrics-open': lyricsVisible, 'liquid-shell': liquidActive, 'optimized-effects': ui.settings.metalQuality === 'optimized' }"
  >
    <q-header v-if="phoneLayout" class="phone-header">
      <button v-if="phoneCanGoBack" class="phone-header-button" type="button" aria-label="Назад" @click="phoneBack">
        <Icon name="chevronLeft" :size="23" />
      </button>
      <RouterLink v-else class="phone-brand" to="/" aria-label="Aureon, главная">
        <img src="/icons/favicon-32x32.png" width="22" height="22" alt="" />
        Aureon
      </RouterLink>
      <button type="button" class="phone-header-button" aria-label="Профиль" @click="phoneProfile = true">
        <img v-if="avatarUrl" :src="avatarUrl" alt="" referrerpolicy="no-referrer" @error="avatarError = true" />
        <Icon v-else name="person" :size="23" />
      </button>
    </q-header>
    <LiquidMetalBackground v-if="liquidAvailable" v-show="!panels.hidden && !panels.mini" :suspended="panels.hidden || panels.mini || background.previewActive || player.fullscreen || lyricsVisible" />
    <Transition name="lyrics-ambient">
      <LyricsBackdrop v-if="!ui.settings.economyMode && lyricsVisible && !panels.hidden && !panels.mini" class="lyrics-shell-backdrop" :cover="player.current?.cover_url || ''" :mode="ui.settings.lyricsBackdrop" :blur="ui.settings.lyricsBackgroundBlur" :opacity="ui.settings.lyricsBackgroundOpacity" :motion="ui.settings.lyricsMotion" />
    </Transition>
    <q-header v-if="!phoneLayout && !panels.hidden && !panels.mini" class="topbar">
      <div
        class="titlebar"
        @mousedown="startWindowDrag"
        @dblclick="toggleWindowMaximize"
      >
        <router-link to="/" class="titlebar-brand" aria-label="Aureon, главная" data-no-drag>
          <img src="/icons/aureon-256.png" width="28" height="28" alt="" /><strong>Aureon</strong>
        </router-link>
        <nav class="page-history" aria-label="История переходов" data-no-drag>
          <button type="button" aria-label="Назад" :disabled="!canStepBack" @click="router.back()"><Icon name="chevronLeft" :size="17" /></button>
          <button type="button" aria-label="Вперёд" :disabled="!canStepForward" @click="router.forward()"><Icon name="chevronRight" :size="17" /></button>
        </nav>
        <div class="topbar-search-wrap" data-no-drag>
          <button v-if="route.name === 'search'" class="search-commands" type="button" @click="tools.open='commands'">
            Команды и плейлисты <kbd class="command-shortcut">Ctrl K</kbd>
          </button>
          <div v-else class="searchbar">
            <Icon name="search" :size="15" class="faint" />
            <input
              v-model="query"
              aria-label="Поиск музыки"
              placeholder="Трек, артист или строчка песни"
              @keyup.enter="submitSearch"
            />
            <button type="button" class="command-shortcut" aria-label="Команды и плейлисты" @click="tools.open='commands'">Ctrl K</button>
            <button v-if="query" type="button" aria-label="Очистить поиск" class="icon-btn icon-xs round" @click="query = ''">
              <Icon name="close" :size="13" />
            </button>
          </div>
        </div>
        <div class="topbar-drag-space" />

        <button v-if="ui.settings.economyMode" type="button" class="icon-btn icon-sm round economy-indicator"
          aria-label="Выключить экономрежим" @click="ui.set('economyMode', false)">
          <Icon name="leaf" :size="17" />
          <q-tooltip>Экономрежим включён · Выключить</q-tooltip>
        </button>
        <button type="button" aria-label="Очередь" :aria-expanded="rightPanel"
          class="icon-btn icon-sm round header-queue"
          :class="{ on: rightPanel }"
          @click="rightPanel = !rightPanel"
        >
          <Icon name="queue" :size="17" />
          <q-tooltip>Очередь</q-tooltip>
        </button>

        <div class="account" role="button" tabindex="0" aria-haspopup="menu" @keydown.enter.self.prevent="($event.currentTarget as HTMLElement).click()" @keydown.space.self.prevent="($event.currentTarget as HTMLElement).click()">
          <div class="account-avatar">
            <img
              v-if="avatarUrl"
              :src="avatarUrl"
              loading="lazy"
              decoding="async"
              referrerpolicy="no-referrer"
              @error="avatarError = true"
            />
            <span v-else class="avatar-monogram">{{ accountInitial }}</span>
          </div>
          <span class="account-name ellipsis">{{ accountName }}</span>
          <Icon name="chevronDown" :size="13" class="account-chevron" />
          <q-menu v-if="showDesktopDrawers" class="menu" anchor="bottom right" self="top right">
            <div class="menu-body profile-menu">
              <div class="profile-head">
                <div class="profile-menu-avatar">
                  <img
                    v-if="avatarUrl"
                    :src="avatarUrl"
                    loading="lazy"
                    decoding="async"
                    referrerpolicy="no-referrer"
                    @error="avatarError = true"
                  />
                  <span v-else class="avatar-monogram">{{
                    accountInitial
                  }}</span>
                </div>
                <div class="profile-menu-id">
                  <div class="profile-menu-name ellipsis">
                    {{ accountName }}
                  </div>
                  <div class="profile-menu-sub ellipsis">{{ accountSub }}</div>
                </div>
              </div>

              <div class="menu-sep" />

              <div
                v-for="link in profileLinks"
                :key="link.to"
                class="menu-item"
                v-close-popup
                @click="router.push(link.to)"
              >
                <Icon :name="link.icon" :size="17" />
                <span>{{ link.label }}</span>
              </div>

              <div class="menu-sep" />

              <button type="button" v-close-popup class="menu-item profile-economy" role="switch"
                :aria-checked="ui.settings.economyMode"
                @click.stop="ui.set('economyMode', !ui.settings.economyMode)">
                <Icon name="leaf" :size="17" />
                <span>Экономрежим<NewBadge feature="economy" /></span>
                <span class="setting-switch" :class="{ on: ui.settings.economyMode }" aria-hidden="true"><i /></span>
              </button>

              <div class="menu-item danger" v-close-popup @click="doLogout">
                <Icon name="logout" :size="17" />
                <span>Выйти из аккаунта</span>
              </div>
            </div>
          </q-menu>
        </div>

        <WindowControls />
      </div>
    </q-header>

    <q-drawer
      v-if="showDesktopDrawers"
      :model-value="true"
      show-if-above
      side="left"
      mini-to-overlay
      :mini="!sidebarOpen"
      :mini-width="railWidth"
      :width="ui.settings.sidebarWidth"
      :breakpoint="0"
      class="sidebar"
    >
      <div ref="sidebarShell" class="sidebar-shell column full-height" :class="{ expanded: sidebarOpen }"
        @pointerenter="enterSidebar" @pointerleave="collapseIdleSidebar" @focusin="openOnKeyboard"
        @focusout="leaveSidebarFocus" @keydown.esc.stop.prevent="closeSidebar(true)" @click.capture="handleSidebarTap">
        <nav ref="navGroup" class="nav-group nav-group-motion" aria-label="Навигация Aureon">
          <div v-if="navIndicator" class="nav-active-pill" aria-hidden="true"
            :style="{ transform: 'translateY(' + navIndicator.top + 'px)', height: navIndicator.height + 'px' }" />
          <button
            v-for="item in nav"
            :key="item.to"
            :ref="element => setNavElement(item.to, element)"
            type="button"
            class="nav nav-motion-item"
            :class="{ on: currentNav === item.to }"
            :aria-label="item.label"
            :aria-current="route.path === item.to ? 'page' : undefined"
            @click="router.push(item.to)"
          >
            <Icon :name="item.icon" :size="18" />
            <span>{{ item.label }}</span>
          </button>
          <button type="button" class="nav nav-motion-item" aria-label="Локальная музыка" @click="tools.open='library'"><Icon name="note" :size="18"/><span>Локальная музыка</span></button>
        </nav>

        <div v-if="sidebarOpen" class="sidebar-playlists column col">
        <div class="nav-sep" />

        <div class="row items-center no-wrap side-head">
          <span class="col">Плейлисты</span>
          <span class="faint t-11">{{
            library.visiblePlaylists.length || ""
          }}</span>
        </div>

        <q-scroll-area class="col">
          <PlaylistFolders
            @dialog-open="holdSidebar('folder')"
            @dialog-close="releaseSidebar('folder')"
          />
          <div
            v-for="pl in sidebarPlaylists"
            :key="pl.kind"
            class="side-item"
            :class="{ on: route.path === `/playlists/${pl.kind}` }"
            @click="router.push(`/playlists/${pl.kind}`)"
          >
            <div
              class="cover"
              style="width: 30px; height: 30px; border-radius: 7px"
            >
              <img
                loading="lazy"
                decoding="async"
                v-if="pl.cover_url"
                :src="pl.cover_url"
              />
              <Icon v-else name="queue" :size="14" class="faint" />
            </div>
            <div class="col" style="min-width: 0">
              <div class="ellipsis t-13">{{ pl.title }}</div>
            </div>
            <Icon
              v-if="library.isPinned(pl.kind)"
              name="pin"
              :size="13"
              class="faint"
            />
            <span v-else class="faint t-11">{{ pl.track_count }}</span>

            <q-menu
              context-menu
              touch-position
              class="menu"
              @before-show="holdSidebar(pl.kind)"
              @hide="releaseSidebar(pl.kind)"
              @vue:unmounted="releaseSidebar(pl.kind)"
            >
              <div class="menu-body" style="min-width: 196px">
                <div
                  class="menu-item"
                  v-close-popup
                  @click="library.togglePin(pl.kind)"
                >
                  <Icon
                    :name="library.isPinned(pl.kind) ? 'pinOff' : 'pin'"
                    :size="17"
                  />
                  <span>{{
                    library.isPinned(pl.kind) ? "Открепить" : "Закрепить"
                  }}</span>
                </div>
                <div
                  class="menu-item"
                  v-close-popup
                  @click="router.push(`/playlists/${pl.kind}`)"
                >
                  <Icon name="queue" :size="17" />
                  <span>Открыть плейлист</span>
                </div>
                <div class="menu-sep" />
                <div
                  class="menu-item"
                  v-close-popup
                  @click="library.toggleHidden(pl.kind)"
                >
                  <Icon
                    :name="library.isHidden(pl.kind) ? 'eye' : 'eyeOff'"
                    :size="17"
                  />
                  <span>{{
                    library.isHidden(pl.kind)
                      ? "Вернуть в коллекцию"
                      : "Скрыть плейлист"
                  }}</span>
                </div>
              </div>
            </q-menu>
          </div>

          <template v-if="library.hiddenPlaylists.length">
            <button
              type="button"
              class="side-hidden-toggle"
              :class="{ open: showHidden }"
              @click="showHidden = !showHidden"
            >
              <span class="side-hidden-chevron">
                <Icon name="chevronRight" :size="12" />
              </span>
              <span class="col">Скрытые</span>
              <span class="side-hidden-count">{{
                library.hiddenPlaylists.length
              }}</span>
            </button>

            <div
              v-for="pl in showHidden ? library.hiddenPlaylists : []"
              :key="`hidden-${pl.kind}`"
              class="side-item side-item-hidden"
              :class="{ on: route.path === `/playlists/${pl.kind}` }"
              @click="router.push(`/playlists/${pl.kind}`)"
            >
              <div
                class="cover"
                style="width: 30px; height: 30px; border-radius: 7px"
              >
                <img
                  loading="lazy"
                  decoding="async"
                  v-if="pl.cover_url"
                  :src="pl.cover_url"
                />
                <Icon v-else name="queue" :size="14" class="faint" />
              </div>
              <div class="col" style="min-width: 0">
                <div class="ellipsis t-13">{{ pl.title }}</div>
              </div>
              <button
                type="button"
                class="icon-btn icon-xs"
                title="Вернуть в коллекцию"
                @click.stop="library.toggleHidden(pl.kind)"
              >
                <Icon name="eye" :size="14" />
              </button>
            </div>
          </template>

          <div
            v-if="!library.playlists.length"
            class="faint t-12 q-px-lg q-py-sm"
          >
            Пусто
          </div>
        </q-scroll-area>
        </div>
        <button class="nav nav-motion-item nav-settings" type="button" aria-label="Настройки" :class="{ selected: route.name === 'settings' }" @click="router.push('/settings')"><Icon name="settings" :size="18" /><span>Настройки</span></button>
      </div>
    </q-drawer>

    <q-drawer
      v-if="showDesktopDrawers"
      v-model="rightPanel"
      side="right"
      :width="318"
      :overlay="$q.screen.width < 1120"
      :breakpoint="0"
      class="rightbar"
    >
      <SideQueue v-if="rightPanel" @close="rightPanel = false" />
    </q-drawer>

    <q-page-container
      v-if="phoneLayout || (!panels.hidden && !panels.mini)"
      style="position: relative"
    >
      <router-view v-slot="{ Component, route: current }">
        <Transition :name="phoneLayout ? 'phone-page' : 'page'" mode="out-in">
          <component :is="Component" :key="current.name === 'settings' ? current.path : current.fullPath" />
        </Transition>
      </router-view>
      <Transition name="lyrics-view" @before-leave="freezeLyricsBounds">
        <LyricsPanel
          v-if="lyricsVisible"
          :style="player.lyricsFullscreen ? undefined : lyricsBox"
          @clip-ready="lyricsClipReady = $event"
        />
      </Transition>
    </q-page-container>

    <div v-if="panels.hidden" class="tray-idle">Играет в фоновом режиме</div>

    <q-footer v-if="phoneLayout" class="phone-footer">
      <PhonePlayer />
      <nav class="phone-tabs" aria-label="Навигация">
        <RouterLink
          v-for="tab in phoneTabs"
          :key="tab.to"
          :to="tab.to"
          :class="{ 'is-active': activePhoneTab === tab.to }"
          :aria-current="activePhoneTab === tab.to ? 'page' : undefined"
        >
          <span class="phone-tab-icon"><Icon :name="tab.icon" :size="23" /></span>
          <span>{{ tab.label }}</span>
        </RouterLink>
      </nav>
    </q-footer>

    <q-dialog v-if="phoneLayout" v-model="phoneProfile" position="bottom" transition-show="slide-up" transition-hide="slide-down">
      <section class="phone-profile" aria-label="Профиль">
        <strong>{{ accountName }}</strong>
        <button v-for="link in phoneProfileLinks" :key="link.to" v-close-popup type="button" @click="router.push(link.to)">
          <Icon :name="link.icon" :size="20" />{{ link.label }}
        </button>
        <button v-close-popup type="button" @click="doLogout">
          <Icon name="logout" :size="20" />Выйти
        </button>
      </section>
    </q-dialog>

    <q-footer
      class="main-player-footer"
      :class="{ 'is-player-covered': playerFooterBlocked, 'is-editing': ui.settings.playerEditMode && !playerFooterBlocked }"
      :inert="playerFooterBlocked"
      v-if="!phoneLayout && !panels.hidden && !panels.mini"
      style="background: var(--bg); border-top: 1px solid var(--line)"
    >
      <PlayerBar />
    </q-footer>

    <MiniScreenDock v-if="!phoneLayout && panels.mini && !panels.hidden" v-slot="{ lyric }">
      <MiniPlayer :lyric="lyric" />
    </MiniScreenDock>

    <TogetherDock v-if="!phoneLayout" />
    <AlbumCoverTransition v-if="!phoneLayout && ui.motionEnabled" />
    <FullscreenPlayer v-if="!phoneLayout" />
    <CreativeFeedback v-if="!phoneLayout && !ui.settings.economyMode" />
    <CommandPalette v-if="commandsOpen" v-model="commandsOpen" />
    <ScreenshotSearchDialog v-if="ocrOpen" v-model="ocrOpen" />
    <LibraryToolsDialog v-if="localLibraryOpen" v-model="localLibraryOpen" />
    <AudioToolsDialog v-if="audioToolsOpen" v-model="audioToolsOpen" />
    <MusicClipDialog v-if="musicClips.isOpen" />
    <TrackLyricsDialog />
    <AppDialog />
  </q-layout>
</template>

<script setup lang="ts">
import NewBadge from "@/components/NewBadge.vue";
import {defineAsyncComponent} from 'vue';
import {useWorkspaceToolsStore,type WorkspaceTool} from '@/stores/workspaceTools';
import {usePlaylistFoldersStore} from '@/stores/playlistFolders';
import {useScrobble} from '@/composables/useScrobble';
import {useMusicClipsStore} from '@/stores/musicClips';
const musicClips = useMusicClipsStore();
onBeforeUnmount(() => musicClips.reset());
const MusicClipDialog=defineAsyncComponent(()=>import('@/components/clips/MusicClipDialog.vue'));
import PlaylistFolders from '@/components/library/PlaylistFolders.vue';
const PhonePlayer = defineAsyncComponent(() => import('@/components/player/PhonePlayer.vue'));
import { phoneLayout } from '@/lib/phoneLayout';
const CreativeFeedback = defineAsyncComponent(() => import('@/components/creative/CreativeFeedback.vue'));
import MiniScreenDock from '@/components/player/MiniScreenDock.vue';
const CommandPalette=defineAsyncComponent(()=>import('@/components/commands/CommandPalette.vue'));
const ScreenshotSearchDialog=defineAsyncComponent(()=>import('@/components/search/ScreenshotSearchDialog.vue'));
const LibraryToolsDialog=defineAsyncComponent(()=>import('@/components/library/LibraryToolsDialog.vue'));
const AudioToolsDialog=defineAsyncComponent(()=>import('@/components/audio/AudioToolsDialog.vue'));
const AlbumCoverTransition = defineAsyncComponent(() => import('@/components/AlbumCoverTransition.vue'));
const LiquidMetalBackground = defineAsyncComponent(() => import('@/components/LiquidMetalBackground.vue'));
import {
  computed,
  nextTick,
  onBeforeUnmount,
  onMounted,
  ref,
  watch,
} from "vue";
const tools = useWorkspaceToolsStore();
const playlistFolders = usePlaylistFoldersStore();
function toolModel(name:WorkspaceTool){return computed({get:()=>tools.open===name,set:(value:boolean)=>{if(value)tools.open=name;else if(tools.open===name)tools.open='';}});}
const commandsOpen=toolModel('commands'),ocrOpen=toolModel('ocr'),localLibraryOpen=toolModel('library'),audioToolsOpen=toolModel('audio');
useScrobble();
function commandKey(event:KeyboardEvent){if((event.ctrlKey||event.metaKey)&&!event.altKey&&!event.shiftKey&&event.code==='KeyK'){if(document.querySelector('.q-dialog')&&tools.open!=='commands')return;event.preventDefault();event.stopImmediatePropagation();tools.open=tools.open==='commands'?'':'commands';}}
import { useRoute, useRouter } from "vue-router";
const SideQueue = defineAsyncComponent(() => import('@/components/player/SideQueue.vue'));
import Icon from "@/components/Icon.vue";
import FullscreenPlayer from "@/components/FullscreenPlayer.vue";
const LyricsBackdrop = defineAsyncComponent(() => import('@/components/lyrics/LyricsBackdrop.vue'));
const LyricsPanel = defineAsyncComponent(() => import('@/components/LyricsPanel.vue'));
const MiniPlayer = defineAsyncComponent(() => import('@/components/MiniPlayer.vue'));
import PlayerBar from "@/components/PlayerBar.vue";
import TogetherDock from "@/components/together/TogetherDock.vue";
import TrackLyricsDialog from "@/components/TrackLyricsDialog.vue";
import AppDialog from "@/components/AppDialog.vue";
import WindowControls from "@/components/WindowControls.vue";
import { trackLyricsDialog } from "@/lib/dialogs";
import {
  bindGlobalHotkeyEvents,
  bindLocalHotkeys,
  unbindGlobalHotkeyEvents,
  unbindLocalHotkeys,
} from "@/lib/hotkeys/runtime";
import { bindTrayEvents, setCloseToTray } from "@/lib/tray";
import {
  releaseStuckPointer,
  startWindowDrag,
  toggleWindowMaximize,
} from "@/lib/window";
import { useAuthStore } from "@/stores/auth";
import { useLibraryStore } from "@/stores/library";
import { useHotkeysStore } from "@/stores/hotkeys";
import { useBackgroundStore } from "@/stores/background";
import { usePanelsStore } from "@/stores/panels";
import { usePlayerStore } from "@/stores/player/index";
import { useListeningTransition } from "@/composables/useListeningTransition";
import { useLyricsFxStore } from "@/stores/lyricsFx";
import { useUiStore } from "@/stores/ui/index";

const route = useRoute();
const router = useRouter();
const canStepBack = computed(() => Boolean(route.fullPath && router.options.history.state.back));
const canStepForward = computed(() => Boolean(route.fullPath && router.options.history.state.forward));
const auth = useAuthStore();
const player = usePlayerStore();
useLyricsFxStore();
const library = useLibraryStore();
const ui = useUiStore();
const panels = usePanelsStore();
const background = useBackgroundStore();
const liquidAvailable = computed(() =>
  !phoneLayout && !ui.settings.economyMode && ui.settings.backgroundMode === 'beauty' && ui.settings.liquidMetal
);
const liquidActive=computed(()=>liquidAvailable.value&&!panels.hidden&&!panels.mini);
const hotkeys = useHotkeysStore();

const railWidth = 56;
const sidebarOpen = ref(false);
const sidebarShell = ref<HTMLElement | null>(null);
type SidebarPopup = number | "folder";
let sidebarPopup: SidebarPopup | null = null;
const query = ref("");
let hoverTimer: ReturnType<typeof setTimeout> | undefined;

function enterSidebar(event: PointerEvent) {
  if (event.pointerType === "touch" || sidebarOpen.value) return;
  clearTimeout(hoverTimer);
  hoverTimer = setTimeout(() => { sidebarOpen.value = true; }, 120);
}

function holdSidebar(popup: SidebarPopup) {
  clearTimeout(hoverTimer);
  sidebarPopup = popup;
}

function releaseSidebar(popup: SidebarPopup) {
  if (sidebarPopup !== popup) return;
  sidebarPopup = null;
  collapseIdleSidebar();
}

function collapseIdleSidebar() {
  clearTimeout(hoverTimer);
  const shell = sidebarShell.value;
  if (sidebarPopup !== null || shell?.matches(":hover") || shell?.querySelector("button:focus-visible")) return;
  sidebarOpen.value = false;
}

function openOnKeyboard(event: FocusEvent) {
  if ((event.target as HTMLElement).matches(":focus-visible")) sidebarOpen.value = true;
}

function leaveSidebarFocus(event: FocusEvent) {
  const shell = event.currentTarget as HTMLElement;
  if (!shell.contains(event.relatedTarget as Node)) collapseIdleSidebar();
}

function closeSidebar(restoreFocus = false) {
  clearTimeout(hoverTimer);
  sidebarPopup = null;
  if (restoreFocus) (navElements.get(currentNav.value) ?? navElements.get("/"))?.focus();
  sidebarOpen.value = false;
}

function handleSidebarTap(event: MouseEvent) {
  if (sidebarOpen.value || !(event instanceof PointerEvent) || event.pointerType !== "touch") return;
  event.stopPropagation();
  sidebarOpen.value = true;
}

watch(() => route.fullPath, () => {
  closeSidebar();
  query.value = route.name === 'search' && typeof route.query.q === 'string' ? route.query.q : '';
}, { immediate: true });
watch(() => panels.hidden || panels.mini, hidden => { if (hidden) closeSidebar(); });
onBeforeUnmount(() => clearTimeout(hoverTimer));

const avatarError = ref(false);
watch(
  () => auth.profile?.avatar_url,
  () => {
    avatarError.value = false;
  },
);
const avatarUrl = computed(() =>
  avatarError.value ? null : auth.profile?.avatar_url || null,
);
const accountName = computed(
  () => auth.profile?.display_name || auth.profile?.login || "Профиль",
);
const accountInitial = computed(() => {
  const src = (auth.profile?.display_name || auth.profile?.login || "").trim();
  return src ? src.charAt(0).toUpperCase() : "☺";
});
const accountLogin = computed(() => {
  const login = auth.profile?.login;
  if (!login || login === auth.profile?.display_name) return "";
  return "@" + login;
});
const accountSub = computed(() =>
  auth.profile?.has_plus
    ? "Яндекс Плюс"
    : accountLogin.value || "Яндекс Музыка",
);

const profileLinks = [
  { to: "/playlists", label: "Коллекция", icon: "library" },
  { to: "/stats", label: "Статистика", icon: "stats" },
  { to: "/settings", label: "Настройки", icon: "settings" },
];
const phoneProfile = ref(false);
const phoneTabs = [
  { to: '/', label: 'Главная', icon: 'home' },
  { to: '/wave', label: 'Волна', icon: 'wave' },
  { to: '/search', label: 'Поиск', icon: 'search' },
  { to: '/playlists', label: 'Коллекция', icon: 'library' },
];
const phoneProfileLinks = [{ to: '/liked', label: 'Мне нравится', icon: 'heart' }, ...profileLinks.slice(1)];
const activePhoneTab = computed(() => {
  if (route.path.startsWith('/playlists') || route.path === '/liked') return '/playlists';
  return route.path;
});
const phoneCanGoBack = computed(() => !phoneTabs.some(tab => tab.to === route.path));

function phoneBack() {
  if (router.options.history.state.back) router.back();
  else void router.replace('/');
}

const showHidden = ref(false);
const sidebarPlaylists = computed(() => library.visiblePlaylists.filter(p=>!playlistFolders.contains(p.kind)));

const rightPanel = computed({
  get: () => panels.queueOpen,
  set: (value: boolean) => {
    panels.queueOpen = value;
  },
});

function freezeLyricsBounds(element: Element) {
  const el = element as HTMLElement;
  const bounds = el.getBoundingClientRect();
  Object.assign(el.style, { position: 'fixed', top: `${bounds.top}px`, left: `${bounds.left}px`, width: `${bounds.width}px`, height: `${bounds.height}px`, right: 'auto', bottom: 'auto' });
}

const lyricsVisible = computed(() => !phoneLayout && player.showLyrics && !!player.current);
if (!phoneLayout) useListeningTransition(
  () => player.fullscreen ? 'player' : lyricsVisible.value ? 'lyrics' : null,
  () => ui.motionEnabled && ui.settings.lyricsMotion,
);
const lyricsClipReady = ref(false);
watch(() => [lyricsVisible.value, player.current?.id] as const, () => { lyricsClipReady.value = false; }, { flush: 'sync' });

const showDesktopDrawers = computed(() => !phoneLayout && !panels.hidden && !panels.mini
  && !player.fullscreen && !lyricsVisible.value);
watch(showDesktopDrawers, visible => { if (!visible) closeSidebar(); });

function guardFooterDuringPlayerOverlay() {
  const blocked = ref(false);
  let releaseTimer: ReturnType<typeof setTimeout> | undefined;
  let releaseVersion = 0;
  function clearRelease() { releaseVersion++; if (releaseTimer !== undefined) clearTimeout(releaseTimer); releaseTimer = undefined; }
  watch(() => player.fullscreen || lyricsVisible.value, open => {
    clearRelease();
    if (open) { blocked.value = true; return; }
    if (!ui.motionEnabled || window.matchMedia('(prefers-reduced-motion: reduce)').matches) { blocked.value = false; return; }
    // Both overlay leave transitions take at most 320ms. Keep clicks and Tab
    // out of the lower player until the fading overlay has actually left.
    const version = releaseVersion;
    if (blocked.value) releaseTimer = setTimeout(() => {
      if (version !== releaseVersion) return;
      releaseTimer = undefined;
      if (!player.fullscreen && !lyricsVisible.value) blocked.value = false;
    }, 340);
  }, { immediate: true, flush: 'sync' });
  onBeforeUnmount(clearRelease);
  return blocked;
}
const playerFooterBlocked = guardFooterDuringPlayerOverlay();

const lyricsBox = computed(() => {
  if (lyricsClipReady.value && ui.videoBackgroundEnabled) {
    return { top: "0px", bottom: "0px", left: "0px", right: "0px" };
  }
  return { top: "40px", bottom: "77px", left: "0px", right: "0px" };
});

const nav = [
  { to: "/", label: "Главное", icon: "home" },
  { to: "/search", label: "Поиск", icon: "search" },
  { to: "/wave", label: "Моя волна", icon: "wave" },
  { to: "/liked", label: "Мне нравится", icon: "heart" },
  { to: "/playlists", label: "Коллекция", icon: "library" },
  { to: "/library", label: "Поиск в библиотеке", icon: "filter" },
  { to: "/stats", label: "Статистика", icon: "stats" },
];

const currentNav = computed(() => route.path.startsWith("/playlists/") ? "/playlists" : route.path);
const navGroup = ref<HTMLElement | null>(null);
const navElements = new Map<string, HTMLElement>();
const navIndicator = ref<{ top: number; height: number } | null>(null);
let navResizeObserver: ResizeObserver | undefined;

function setNavElement(path: string, element: unknown) {
  if (element instanceof HTMLElement) navElements.set(path, element);
  else navElements.delete(path);
}

function updateNavIndicator() {
  const group = navGroup.value;
  const active = navElements.get(currentNav.value);
  if (!group || !active?.isConnected) { navIndicator.value = null; return; }
  const groupBounds = group.getBoundingClientRect();
  const itemBounds = active.getBoundingClientRect();
  navIndicator.value = {
    top: itemBounds.top - groupBounds.top,
    height: itemBounds.height,
  };
}

watch(() => route.path, () => { void nextTick(updateNavIndicator); }, { flush: 'post' });
watch(navGroup, group => {
  navResizeObserver?.disconnect();
  if (group) navResizeObserver?.observe(group);
  void nextTick(updateNavIndicator);
}, { flush: 'post' });

function submitSearch() {
  if (!query.value.trim()) return;
  void router.push({ name: "search", query: { q: query.value.trim() } });
}

async function doLogout() {
  await auth.logout();
  void router.replace("/login");
}

const hotkeyHandlers = {
  toggle: () => player.toggle(),
  mute: () => player.toggleMute(),
  seekForward: () =>
    player.seek(Math.min(player.duration || 0, player.progress + 5)),
  seekBackward: () => player.seek(Math.max(0, player.progress - 5)),
  volumeUp: () =>
    player.setVolume(Math.round(Math.min(1, player.volume + 0.05) * 100) / 100),
  volumeDown: () =>
    player.setVolume(Math.round(Math.max(0, player.volume - 0.05) * 100) / 100),
  like: () => {
    void player.like();
  },
  dislike: () => {
    void player.dislike();
  },
  repeat: () => player.cycleRepeat(),
  shuffle: () => player.toggleShuffle(),
  next: () => {
    void player.next(false);
  },
  prev: () => {
    void player.prev();
  },
  lyrics: () => player.toggleLyrics(),
  queue: () => panels.toggleQueue(),
};


onMounted(() => {
  void library.init();
  if (ui.settings.resumeLastSession) {
    void player.restoreSession(!phoneLayout && ui.settings.resumeAutoplay);
  }
  if (phoneLayout) return;
  window.addEventListener('keydown',commandKey,true);
  navResizeObserver = new ResizeObserver(updateNavIndicator);
  if (navGroup.value) navResizeObserver.observe(navGroup.value);
  updateNavIndicator();
  hotkeys.load();
  bindLocalHotkeys((signature) => hotkeys.resolve(signature), hotkeyHandlers);
  void bindGlobalHotkeyEvents(hotkeyHandlers);
  void hotkeys.applyGlobal();
  void setCloseToTray(ui.settings.minimizeToTray);
  void bindTrayEvents({
    onToggle: () => player.toggle(),
    onNext: () => {
      void player.next(false);
    },
    onPrev: () => {
      void player.prev();
    },
    onLike: () => {
      void player.like();
    },
    onHidden: () => {
      panels.queueOpen = false;
      panels.hidden = true;
      player.releaseMemory();
    },
    onShown: () => {
      panels.hidden = false;
    },
  });
});

watch(
  () => ui.settings,
  () => {
    ui.apply();
    if (!phoneLayout) {
      void player.syncPresence();
      void setCloseToTray(ui.settings.minimizeToTray);
    }
  },
  { deep: true, immediate: true },
);

function onWindowFocus() {
  releaseStuckPointer();
}

watch(
  () => route.fullPath,
  () => {
    player.closeLyrics();
    trackLyricsDialog.open = false;
    document.documentElement.dataset.route = route.path.startsWith("/settings")
      ? "settings"
      : route.path.replace(/^\//, "").split("/")[0] || "home";
  },
  { immediate: true },
);

window.addEventListener("focus", onWindowFocus);

onBeforeUnmount(() => {
  window.removeEventListener('keydown',commandKey,true);
  navResizeObserver?.disconnect();
  window.removeEventListener("focus", onWindowFocus);
  unbindLocalHotkeys();
  unbindGlobalHotkeyEvents();
});
</script>

<style scoped>
.main-player-footer.is-player-covered { pointer-events:none; }
.main-player-footer.is-editing { z-index: 3001; }
.command-shortcut{border:1px solid var(--line);border-radius:5px;white-space:nowrap;background:transparent;color:var(--fg-dim);font-size:10px;padding:3px 5px;cursor:pointer}
.nav-group-motion {
  position: relative;
  isolation: isolate;
}
.nav-active-pill {
  top: 0;
  inset-inline: 10px;
  position: absolute;
  z-index: 0;
  border-radius: var(--row-radius);
  background: var(--accent-wash);
  pointer-events: none;
}
@media (prefers-reduced-motion: no-preference) {
  html:not(.no-motion) .nav-active-pill { transition: transform 210ms cubic-bezier(.22,.72,.22,1); }
}
.nav.nav-motion-item {
  position: relative;
  z-index: 1;
  width: calc(100% - 20px);
  appearance: none;
  border: 0;
  background: transparent;
  font-family: inherit;
  text-align: left;
}
.nav.nav-motion-item:hover {
  background: var(--hover);
}
.nav.nav-motion-item.selected, .nav.nav-motion-item.on {
  background: transparent;
  box-shadow: none;
  color: var(--accent-ink);
  font-weight: 650;
}
.nav.nav-settings {
  margin-top: auto;
  margin-bottom: 8px;
  flex: none;
}
.nav.nav-settings.selected { background: var(--accent-wash); }
.nav.nav-motion-item:focus-visible {
  outline: 2px solid var(--accent);
  outline-offset: -2px;
}
.liquid-shell .nav-active-pill {
  background: linear-gradient(130deg, rgba(186, 181, 202, .19), rgba(71, 69, 84, .2));
  box-shadow: inset 0 0 0 1px rgba(218, 208, 239, .25), inset 0 1px 0 rgba(255, 255, 255, .13);
}
</style>
