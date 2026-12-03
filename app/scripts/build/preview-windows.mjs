import { execFileSync } from 'node:child_process';
import { existsSync, mkdtempSync, readFileSync, rmSync, rmdirSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { delimiter, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const app = fileURLToPath(new URL('../../', import.meta.url));
const config = JSON.parse(readFileSync(join(app, 'src-tauri/tauri.preview.conf.json'), 'utf8'));
const host = execFileSync('rustc', ['-vV'], { encoding: 'utf8' }).match(/^host: (.+)$/m)?.[1].trim();
const target = process.env.CARGO_BUILD_TARGET || host;
if (!target?.includes('-windows-')) throw new Error('A Windows Rust target is required for the preview MSI.');

function findLoader() {
  const name = 'WebView2Loader.dll';
  const loader = process.env.AUREON_PREVIEW_WEBVIEW2_LOADER || process.env.PATH.split(delimiter)
    .map(dir => join(dir, name)).find(existsSync);
  if (!loader || !existsSync(loader)) throw new Error('Set AUREON_PREVIEW_WEBVIEW2_LOADER to the loader DLL for your target.');
  return resolve(loader);
}

function buildPreview() {
  execFileSync(process.execPath, [
    'node_modules/@tauri-apps/cli/tauri.js', 'build', '--bundles', 'msi', '--config', JSON.stringify(config),
  ], { cwd: app, stdio: 'inherit' });
}

if (target.endsWith('-gnu') || target.endsWith('-gnullvm')) {
  const loader = findLoader();
  const escapes = { '&': '&amp;', '"': '&quot;', '<': '&lt;', '>': '&gt;', '$': '$$' };
  const source = loader.replace(/[&"<>$]/g, char => escapes[char]);
  const fragment = readFileSync(join(app, 'src-tauri/installer/preview-loader.wxs.in'), 'utf8');
  const directory = mkdtempSync(join(tmpdir(), 'aureon-preview-'));
  const path = join(directory, 'preview-loader.wxs');
  try {
    writeFileSync(path, fragment.replace('@LOADER_PATH@', () => source));
    config.bundle.windows.wix.fragmentPaths = [path];
    config.bundle.windows.wix.componentRefs = ['AureonWebView2Loader'];
    buildPreview();
  } finally {
    rmSync(path, { force: true });
    rmdirSync(directory);
  }
} else {
  buildPreview();
}
