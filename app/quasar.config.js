import { defineConfig } from "@quasar/app-vite/wrappers";
import { fileURLToPath } from "node:url";
import { releaseBadgePlugin } from './scripts/build/release-bases.mjs';
import { version } from './package.json';
import { prepareFeatureAssets } from './scripts/prepare-feature-assets.mjs';

export default defineConfig(() => {
  return {
    boot: ["native", "auth"],

    css: ["app.scss"],

    extras: ["roboto-font", "material-icons"],

    build: {
      beforeDev: prepareFeatureAssets,
      beforeBuild: prepareFeatureAssets,
      extendViteConf(config) {
        config.plugins ??= [];
        config.plugins.push(releaseBadgePlugin(version));
        config.server ??= {};
        config.server.watch = { ...config.server.watch, ignored: ["**/src-tauri/**"] };
      },
      target: {
        browser: ["es2022", "edge111", "firefox115", "chrome115", "safari15"],
        node: "node20",
      },
      typescript: {
        strict: true,
        vueShim: true,
      },
      vueRouterMode: "hash",
      distDir: "dist/spa",
      alias: {
        "@": fileURLToPath(new URL("./src", import.meta.url)),
      },
    },

    devServer: {
      port: 9000,
      open: false,
    },

    framework: {
      config: {
        dark: true,
      },
      plugins: ["Notify", "Loading", "Dialog"],
    },

    animations: [],

    ssr: false,
  };
});
