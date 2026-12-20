import test from 'node:test';
import { browserOptions, checkLayout } from './browserLayout.mjs';

test('karaoke follows seeks and respects motion, highlight and economy preferences', browserOptions, () =>
  checkLayout('lyricMotion.js', [[670, 540], [1200, 800]]));
