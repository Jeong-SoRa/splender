import { copyFileSync, mkdirSync } from 'node:fs';
import { join } from 'node:path';

const distDir = join(import.meta.dirname, '..', 'dist');

mkdirSync(join(distDir, 'poke'), { recursive: true });
copyFileSync(join(distDir, 'index.html'), join(distDir, 'poke', 'index.html'));
