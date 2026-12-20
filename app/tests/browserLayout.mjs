import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const browser = process.env.AUREON_TEST_CHROME ||
  ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const root = fileURLToPath(new URL('../', import.meta.url));

export const browserOptions = { skip: browser ? false : 'Set AUREON_TEST_CHROME to run the browser layout test' };

export async function checkLayout(fixture, sizes) {
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const parent = await realpath(tmpdir());
  const dir = await mkdtemp(join(parent, 'aureon-layout-'));
  try {
    await build({
      root, configFile: false, envFile: false, publicDir: false, logLevel: 'error',
      cacheDir: join(dir, 'cache'),
      plugins: [vue({ template: { transformAssetUrls: false } })],
      resolve: { alias: { '@': join(root, 'src') } },
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        outDir: dir, emptyOutDir: false, minify: false, target: 'es2022',
        lib: { entry: join(root, 'tests/fixtures', fixture), name: 'LayoutTest',
          formats: ['iife'], fileName: () => 'layout.js', cssFileName: 'layout' },
      },
    });
    const frames = sizes.map(([w, h]) => `<iframe width="${w}" height="${h}" srcdoc='<meta charset="utf-8"><link rel="stylesheet" href="layout.css"><div id="q-app"></div><script src="layout.js"></script>'></iframe>`);
    const page = join(dir, 'check.html');
    await writeFile(page, '<!doctype html><body>' + frames.join(''));
    const { stdout } = await promisify(execFile)(browser, [
      '--headless=new', '--no-first-run', '--disable-background-networking', '--disable-gpu',
      '--mute-audio', '--user-data-dir=' + join(dir, 'profile'), '--virtual-time-budget=3000',
      '--dump-dom', pathToFileURL(page).href,
    ], { windowsHide: true, timeout: 30000 });
    const result = Array.from(stdout.matchAll(/<iframe [^>]+>/g), ([frame]) => frame.match(/data-check="([^"]+)"/)?.[1] ?? 'no result');
    assert.deepEqual(result, sizes.map(() => 'ok'), sizes.map(([w, h], index) => w + '×' + h + ' ' + result[index]).join('\n'));
  } finally {
    assert.equal(await realpath(dir), dir);
    await rm(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
    assert.equal(existsSync(dir), false);
  }
}
