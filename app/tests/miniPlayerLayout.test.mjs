import test from 'node:test';
import { browserOptions, checkLayout } from './browserLayout.mjs';

test('mini player keeps long titles and lyrics clear of its controls', browserOptions, () =>
  checkLayout('miniPlayerLayout.js', [[300, 120], [320, 120], [360, 140], [396, 152], [510, 184], [320, 320], [300, 260], [320, 60]]));
