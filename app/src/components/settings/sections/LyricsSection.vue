<template>
  <section id="settings-lyrics" class="settings-group">
    <div class="setting-row source-picker">
      <div class="setting-copy">
        <b>Источник текста</b>
      </div>
      <div class="settings-choice" role="group" aria-label="Источник текста">
        <button
          v-for="item in sources"
          :key="item.value"
          :class="{ on: ui.settings.lyricsSource === item.value }"
          @click="ui.set('lyricsSource', item.value)"
        >
          {{ item.label }}
        </button>
        <ExtraLyricsSources :model-value="ui.settings.lyricsSource" @select="ui.set('lyricsSource', $event)" />
      </div>
    </div>
    <EconomyNotice>Подсвечивается вся строка. Фоны и эффекты приостановлены.</EconomyNotice>
    <div class="lyrics-design">
      <div class="lettering" :style="{ textAlign: ui.settings.lyricsAlign }"
        :class="{ glow: !ui.settings.economyMode && ui.settings.lyricsGlow }" aria-label="Предпросмотр текста">
        <img v-if="!ui.settings.economyMode && ui.settings.lyricsBackdrop === 'cover' && player.current?.cover_url"
          :src="player.current.cover_url" alt="" decoding="async" />
        <div v-else-if="!ui.settings.economyMode && ui.settings.lyricsBackdrop === 'gradient'" class="color-wash" :style="style" />
        <span v-for="(line, index) in example" :key="index" :title="line">{{ line }}</span>
      </div>
      <div class="type-tools">
        <div class="setting-row">
          <div class="setting-copy">
            <b>Шрифт</b>
          </div>
          <div class="settings-choice">
            <button
              v-for="item in fonts"
              :key="item.value"
              :class="{ on: ui.settings.lyricsFont === item.value }"
              @click="ui.set('lyricsFont', item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>

        <div v-if="ui.settings.lyricsFont === 'custom'" class="setting-row">
          <div class="setting-copy">
            <b>Свой шрифт</b>
            <span>
              Укажи название шрифта, установленного на компьютере.
            </span>
          </div>
          <input
            class="settings-input"
            type="text"
            placeholder="Inter"
            :value="ui.settings.lyricsFontCustom"
            @change="onCustomFont"
          />
        </div>

        <div class="setting-row">
          <div class="setting-copy">
            <b>Выравнивание</b>
          </div>
          <div class="settings-choice">
            <button
              v-for="item in aligns"
              :key="item.value"
              :class="{ on: ui.settings.lyricsAlign === item.value }"
              @click="ui.set('lyricsAlign', item.value)"
            >
              {{ item.label }}
            </button>
          </div>
        </div>
        <SettingSlider
          label="Размер строк"
          :model-value="ui.settings.lyricsFontSize"
          :min="18"
          :max="72"
          :step="1"
          suffix=" px"
          @update:model-value="ui.set('lyricsFontSize', $event)"
        />

        <SettingSlider
          label="Межстрочный интервал"
          :model-value="ui.settings.lyricsLineHeight"
          :min="1"
          :max="1.8"
          :step="0.02"
          suffix=""
          @update:model-value="ui.set('lyricsLineHeight', $event)"
        />

        <SettingSlider
          label="Жирность"
          :model-value="ui.settings.lyricsWeight"
          :min="400"
          :max="900"
          :step="50"
          suffix=""
          @update:model-value="ui.set('lyricsWeight', $event)"
        />

        <SettingSlider
          label="Яркость остальных строк"
          :model-value="ui.settings.lyricsInactive"
          :min="8"
          :max="70"
          :step="1"
          suffix="%"
          @update:model-value="ui.set('lyricsInactive', $event)"
        />

        <SettingSlider v-if="!ui.settings.economyMode"
          label="Размытие строк"
          :model-value="ui.settings.lyricsLineBlur"
          :min="0"
          :max="8"
          :step="0.5"
          suffix=" px"
          @update:model-value="ui.set('lyricsLineBlur', $event)"
        />
      </div>
    </div>
    <SettingsDetails v-if="!ui.settings.economyMode" label="Фон и эффекты">
      <div class="setting-row">
        <div class="setting-copy">
          <b>Фон панели</b><span>Что показывать за текстом.</span>
        </div>
        <div class="settings-choice">
          <button
            v-for="item in backdrops"
            :key="item.value"
            :class="{ on: ui.settings.lyricsBackdrop === item.value }"
            @click="ui.set('lyricsBackdrop', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>

      <SettingSlider
        label="Размытие фона"
        description="Размытие обложки за текстом."
        :model-value="ui.settings.lyricsBackgroundBlur"
        :min="0"
        :max="90"
        :step="1"
        suffix=" px"
        @update:model-value="ui.set('lyricsBackgroundBlur', $event)"
      />

      <SettingSlider
        label="Яркость фона"
        description="Насколько виден фон."
        :model-value="ui.settings.lyricsBackgroundOpacity"
        :min="0"
        :max="100"
        :step="1"
        suffix="%"
        @update:model-value="ui.set('lyricsBackgroundOpacity', $event)"
      />

      <SettingToggle
        :model-value="ui.settings.lyricsGlow"
        label="Свечение активной строки"
        description="Мягкий свет вокруг текущей строки."
        @update:model-value="ui.set('lyricsGlow', $event)"
      />

      <SettingToggle
        :model-value="ui.settings.lyricsMotion"
        label="Анимация строк"
        description="Плавно прокручивать и увеличивать активную строку."
        @update:model-value="ui.set('lyricsMotion', $event)"
      />

      <SettingToggle
        :model-value="ui.settings.lyricsFxEnabled"
        label="Акценты в тексте"
        description="Редкие эффекты на отдельных словах."
        @update:model-value="ui.set('lyricsFxEnabled', $event)"
      />
    </SettingsDetails>
    <SettingsDetails label="Караоке и управление">
      <SettingToggle
        :model-value="ui.settings.lyricsShowArtwork"
        label="Большая обложка"
        description="Показывать обложку рядом с текстом."
        @update:model-value="ui.set('lyricsShowArtwork', $event)"
      />
      <SettingToggle v-if="!ui.settings.economyMode"
        :model-value="ui.settings.lyricsHighlight === 'karaoke'"
        label="Караоке по словам"
        description="При выключении подсвечивается вся активная строка."
        @update:model-value="ui.set('lyricsHighlight', $event ? 'karaoke' : 'white')"
      />
      <SettingToggle
        :model-value="ui.settings.lyricsShowSourcePicker"
        label="Выбор источника в плеере"
        description="Показывать «Авто» и кнопки провайдеров над текстом песни."
        @update:model-value="ui.set('lyricsShowSourcePicker', $event)"
      />

      <SettingToggle
        label="Кнопки рядом с поиском"
        description="Разместить панель управления в строке поиска по тексту."
        :model-value="ui.settings.lyricsToolsInline"
        @update:model-value="ui.set('lyricsToolsInline', $event)"
      />
      <LyricsToolOrder />
    </SettingsDetails>
    <SettingsDetails label="Текст поверх клипа">
      <ClipLyricsSettings />
    </SettingsDetails>
    <SettingsDetails label="Авторы и разборы Genius">
      <SettingToggle
        :model-value="ui.settings.lyricsShowCredits"
        label="Участники записи"
        description="Авторы и продюсеры из Genius под текстом песни."
        @update:model-value="ui.set('lyricsShowCredits', $event)"
      />

      <SettingToggle
        :model-value="ui.settings.lyricsShowOrigin"
        label="Подпись «Источник»"
        description="Название сервиса, из которого загружен текст."
        @update:model-value="ui.set('lyricsShowOrigin', $event)"
      />
      <SettingToggle
        :model-value="ui.settings.lyricsAnnotations"
        label="Разборы строк"
        description="Отмечать строки с комментариями на Genius."
        @update:model-value="ui.set('lyricsAnnotations', $event)"
      />

      <div v-if="ui.settings.lyricsAnnotations" class="setting-row">
        <div class="setting-copy">
          <b>Как отмечать</b>
          <span>
            Левая кнопка мыши перематывает трек, правая открывает значок разбора.
          </span>
        </div>
        <div class="settings-choice">
          <button
            v-for="item in marks"
            :key="item.value"
            :class="{ on: ui.settings.lyricsAnnotationMark === item.value }"
            @click="ui.set('lyricsAnnotationMark', item.value)"
          >
            {{ item.label }}
          </button>
        </div>
      </div>
    </SettingsDetails>
    <div class="setting-row">
      <div class="setting-copy">
        <b>Сбросить вид текста</b>
        <span>Шрифт, фон, эффекты и источник вернутся к исходным.</span>
      </div>
      <button
        class="settings-reset-button"
        type="button"
        @click="ui.resetLyrics()"
      >
        Сбросить
      </button>
    </div>
  </section>
</template>

<script setup lang="ts">
import { computed } from "vue";
import EconomyNotice from "../EconomyNotice.vue";
import { usePlayerStore } from "@/stores/player";
import { useCoverPalette } from "@/composables/useCoverPalette";
import SettingsDetails from "../SettingsDetails.vue";
import ClipLyricsSettings from "@/components/lyrics/ClipLyricsSettings.vue";
import LyricsToolOrder from "@/components/lyrics/LyricsToolOrder.vue";
import ExtraLyricsSources from "@/components/lyrics/ExtraLyricsSources.vue";
import SettingSlider from "@/components/settings/SettingSlider.vue";
import SettingToggle from "@/components/settings/SettingToggle.vue";
import type {
  LyricsAlign,
  LyricsAnnotationMark,
  LyricsBackdrop,
  LyricsFont,
  LyricsSource,
} from "@/stores/ui/defaults";
import { useUiStore } from "@/stores/ui/index";

const ui = useUiStore();
const player = usePlayerStore();
const { style } = useCoverPalette(() => ui.settings.lyricsBackdrop === "gradient" ? player.current?.cover_url : null);
const example = computed(() => {
  const lines = player.lyrics?.track_id === player.current?.id ? player.lyrics?.lines : null;
  const sample = lines?.slice(0, 12).map(line => line.text.trim()).filter(line => line && !line.startsWith("[")).slice(0, 3);
  return sample?.length === 3 ? sample : ["Строка выше", "Активная строка", "Строка ниже"];
});

const sources: Array<{ value: LyricsSource; label: string }> = [
  { value: "auto", label: "Авто" },
  { value: "lrclib", label: "LRCLIB" },
  { value: "genius", label: "Genius" },
  { value: "yandex", label: "Яндекс" },
];

const fonts: Array<{ value: LyricsFont; label: string }> = [
  { value: "sans", label: "Гротеск" },
  { value: "serif", label: "Антиква" },
  { value: "mono", label: "Моно" },
  { value: "custom", label: "Свой" },
];

function onCustomFont(event: Event) {
  ui.set("lyricsFontCustom", (event.target as HTMLInputElement).value.trim());
}

const aligns: Array<{ value: LyricsAlign; label: string }> = [
  { value: "left", label: "Слева" },
  { value: "center", label: "По центру" },
  { value: "right", label: "Справа" },
];

const backdrops: Array<{ value: LyricsBackdrop; label: string }> = [
  { value: "cover", label: "Обложка" },
  { value: "gradient", label: "Градиент" },
  { value: "solid", label: "Без фона" },
];

const marks: Array<{ value: LyricsAnnotationMark; label: string }> = [
  { value: "underline", label: "Подчёркивание" },
  { value: "tint", label: "Заливка" },
  { value: "dot", label: "Значок" },
  { value: "off", label: "Без метки" },
];
</script>

<style scoped lang="scss">
#settings-lyrics .source-picker { padding-top: 0; }
.lyrics-design {
  display: grid;
  grid-template-columns: minmax(0, .84fr) minmax(0, 1.16fr);
  gap: 0 clamp(18px, 3cqi, 30px);
  margin-block: 12px 20px;
  align-items: start;
}
.lettering {
  display: grid;
  align-content: center;
  position: sticky;
  top: 16px;
  min-width: 0;
  height: clamp(225px, 36cqi, 312px);
  padding: 20px;
  gap: .3em;
  overflow: hidden;
  border-radius: calc(var(--pref-corner) * 1.35);
  isolation: isolate;
  background: #131316;
  color: white;
  font-family: var(--lyrics-font);
  font-size: calc(var(--lyrics-size) * .72);
  font-weight: var(--lyrics-weight);
  line-height: var(--lyrics-line-height);
  letter-spacing: -.036em;
  img, .color-wash {
    position: absolute;
    inset: 0;
    width: 100%;
    height: 100%;
    object-fit: cover;
    z-index: -1;
    opacity: var(--lyrics-bg-opacity);
    pointer-events: none;
  }
  img { filter: blur(calc(var(--lyrics-bg-blur) * .45)) brightness(.62); transform: scale(1.2); }
  .color-wash { background: radial-gradient(at 100% 10%, var(--cover-muted, var(--accent)), var(--cover-dark, #17131e)); }
  span {
    display: block;
    min-width: 0;
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
    padding-bottom: .08em;
  }
  span:not(:nth-of-type(2)) { opacity: var(--lyrics-inactive); filter: blur(calc(var(--lyrics-line-blur) * .65)); }
  &.glow span:nth-of-type(2) { text-shadow: 0 0 .8em rgb(255 255 255 / .45); }
}
.type-tools {
  min-width: 0;
  :deep(.setting-row) { min-height: 48px; gap: 8px; padding-block: 10px; }
  :deep(.setting-row:first-child) { padding-top: 0; }
  :deep(.setting-row:not(.setting-slider-row) > .setting-copy) { flex: 1 1 92px; }
  :deep(.setting-slider-control) { flex-basis: min(56%, 248px); gap: 4px; }
  :deep(.setting-slider-row .setting-copy b) { font-size: calc(13px * var(--text-scale, 1)); }
  :deep(.setting-row .settings-choice button) { padding-inline: 9px; }
}
#settings-lyrics :deep(.clip-lyrics-options legend) { display: none; }
#settings-lyrics :deep(.clip-lyrics-options label) { font-size: calc(14px * var(--text-scale, 1)); min-height: 42px; }
@container settings-body (max-width: 685px) {
  .lyrics-design { grid-template-columns: minmax(0, 1fr); row-gap: 18px; }
  .lettering { position: relative; top: 0; height: 168px; }
}
@container settings-body (max-width: 510px) {
  .type-tools :deep(.setting-slider-control) { flex: none; }
}
</style>
