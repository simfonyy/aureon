import test from 'node:test';
import { browserOptions, checkLayout } from './browserLayout.mjs';

test('folder dialog and playlist actions survive leaving the sidebar and release it on close', browserOptions, () =>
  checkLayout('sidebarPlaylists.js', [[920, 720]]));
