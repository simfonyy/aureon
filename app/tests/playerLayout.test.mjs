import test from 'node:test';
import { browserOptions, checkLayout } from './browserLayout.mjs';

test('edit inline controls directly and fit the progress bar and clip options', browserOptions, () =>
  checkLayout('playerLayout.js', [[760, 560], [891, 600], [940, 600], [1024, 768], [1080, 640], [1081, 640], [1200, 800], [1440, 900]]));
