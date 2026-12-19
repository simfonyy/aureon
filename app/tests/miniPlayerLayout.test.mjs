import assert from 'node:assert/strict';
import { execFile } from 'node:child_process';
import { existsSync } from 'node:fs';
import { mkdtemp, realpath, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { promisify } from 'node:util';

const browser = process.env.AUREON_TEST_CHROME ||
  ['/usr/bin/google-chrome', '/usr/bin/chromium'].find(existsSync);
const root = fileURLToPath(new URL('../', import.meta.url));

test('mini player keeps its controls visible when long titles replace short ones', {
  skip: browser ? false : 'Set AUREON_TEST_CHROME to run the browser layout test',
}, async () => {
  const { build } = await import('vite');
  const { default: vue } = await import('@vitejs/plugin-vue');
  const parent = await realpath(tmpdir());
  const dir = await mkdtemp(join(parent, 'aureon-mini-'));
  try {
    await build({
      root, configFile: false, envFile: false, publicDir: false, logLevel: 'error',
      cacheDir: join(dir, 'cache'),
      plugins: [vue({ template: { transformAssetUrls: false } })],
      resolve: { alias: { '@': join(root, 'src') } },
      define: { 'process.env.NODE_ENV': '"production"' },
      build: {
        outDir: dir, emptyOutDir: false, minify: false, target: 'es2022',
        lib: { entry: join(root, 'tests/fixtures/miniPlayerLayout.js'), name: 'MiniLayout',
          formats: ['iife'], fileName: () => 'mini.js', cssFileName: 'mini' },
      },
    });
    const sizes = [[300, 120], [396, 152], [320, 320], [300, 260], [320, 60]];
    const frames = sizes.map(([w, h]) => `<iframe width="${w}" height="${h}" srcdoc='<meta charset="utf-8"><link rel="stylesheet" href="mini.css"><div id="q-app"></div><script src="mini.js"></script>'></iframe>`);
    const page = join(dir, 'check.html');
    await writeFile(page, '<!doctype html><body>' + frames.join(''));
    const { stdout } = await promisify(execFile)(browser, [
      '--headless=new', '--no-first-run', '--disable-background-networking', '--disable-gpu',
      '--mute-audio', '--user-data-dir=' + join(dir, 'profile'), '--virtual-time-budget=3000',
      '--dump-dom', pathToFileURL(page).href,
    ], { windowsHide: true, timeout: 30000 });
    assert.equal(stdout.match(/data-check="ok"/g)?.length, sizes.length, stdout);
  } finally {
    assert.equal(await realpath(dir), dir);
    await rm(dir, { recursive: true, force: true, maxRetries: 6, retryDelay: 250 });
    assert.equal(existsSync(dir), false);
  }
});
