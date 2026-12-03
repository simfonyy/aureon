import { defineStore } from "pinia";
import { Notify } from "quasar";
import { api } from "@/api/client";

export const windowPinSupported = /Windows/i.test(navigator.userAgent);

export const usePanelsStore = defineStore("panels", {
  state: () => ({
    queueOpen: false,
    hidden: false,
    mini: false,
    miniBusy: false,
    pinBusy: false,
    miniPinned: false,
  }),

  actions: {
    toggleQueue() {
      this.queueOpen = !this.queueOpen;
    },

    openQueue() {
      this.queueOpen = true;
    },

    closeQueue() {
      this.queueOpen = false;
    },

    async enterMini() {
      if (this.miniBusy || this.mini) return;
      this.miniBusy = true;
      try {
        const { useUiStore } = await import("@/stores/ui/index");
        const ui = useUiStore();
        await api.enterMiniPlayer(
          ui.settings.miniWidth,
          ui.settings.miniHeight,
          !windowPinSupported && ui.settings.miniPinned,
        );
        this.miniPinned = !windowPinSupported && ui.settings.miniPinned;
        this.mini = true;
      } catch (e) {
        this.mini = false;
        this.miniPinned = false;
        Notify.create({
          type: "negative",
          message:
            e instanceof Error ? e.message : "Не удалось включить мини-плеер",
        });
      } finally {
        this.miniBusy = false;
      }
    },

    async exitMini() {
      if (this.miniBusy || !this.mini) return;
      this.miniBusy = true;
      try {
        await api.exitMiniPlayer();
        this.mini = false;
        this.miniPinned = false;
      } catch {
        Notify.create({ type: "negative", message: "Не удалось восстановить окно" });
      } finally {
        this.miniBusy = false;
      }
    },

    async toggleMiniPin() {
      if (!this.mini || this.pinBusy || this.miniBusy) return;
      this.pinBusy = true;
      try {
        const { useUiStore } = await import("@/stores/ui/index");
        const ui = useUiStore();
        const pinned = !this.miniPinned;
        await api.pinMiniPlayer(pinned, ui.settings.miniPinAllWindows);
        this.miniPinned = pinned;
        if (!windowPinSupported) ui.set("miniPinned", pinned);
      } catch (error) {
        Notify.create({ type: "warning", message: error instanceof Error ? error.message : "Не удалось закрепить мини-плеер" });
      } finally {
        this.pinBusy = false;
      }
    },

    async toggleMini() {
      if (this.mini) await this.exitMini();
      else await this.enterMini();
    },
  },
});
