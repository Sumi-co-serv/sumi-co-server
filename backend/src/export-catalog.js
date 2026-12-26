import { writeFileSync } from 'node:fs';
import { metadata } from './catalog.js';
writeFileSync(new URL('../catalog.public.json', import.meta.url),
  JSON.stringify(metadata, null, 2)+'\n');
