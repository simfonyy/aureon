<template>
  <div class="listening-transport" role="group" aria-label="Управление воспроизведением">
    <button type="button" aria-label="Перемешать" :aria-pressed="player.shuffle" @click="player.toggleShuffle()">
      <Icon name="shuffle" :size="19" /><q-tooltip>Перемешать</q-tooltip>
    </button>
    <button type="button" aria-label="Предыдущий трек" :disabled="!player.hasPrev && player.progress <= 3" @click="player.prev()">
      <Icon name="prev" :size="26" />
    </button>
    <button type="button" class="listening-play" :aria-busy="player.loading && player.playRequested" :aria-label="player.playRequested ? 'Пауза' : 'Воспроизвести'" @click="player.toggle()">
      <q-spinner v-if="player.loading && player.playRequested" size="21px" />
      <Icon v-else :name="player.playRequested ? 'pause' : 'play'" :size="26" />
    </button>
    <button type="button" aria-label="Следующий трек" :disabled="!player.hasNext" @click="player.next()">
      <Icon name="next" :size="26" />
    </button>
    <button type="button" :aria-label="player.repeat === 'one' ? 'Повтор трека' : 'Повтор'" :aria-pressed="player.repeat !== 'off'" @click="player.cycleRepeat()">
      <Icon :name="player.repeat === 'one' ? 'repeatOne' : 'repeat'" :size="19" /><q-tooltip>Повтор</q-tooltip>
    </button>
  </div>
</template>

<script setup lang="ts">
import Icon from '@/components/Icon.vue';
import { usePlayerStore } from '@/stores/player';
const player = usePlayerStore();
</script>
