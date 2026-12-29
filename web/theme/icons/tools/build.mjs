// Rebuild every Studiolo icon: node web/theme/icons/tools/build.mjs
// Part files: apps-a.mjs, apps-b.mjs -> apps/; ui-a.mjs, ui-b.mjs, ui-c.mjs -> ui/; files.mjs -> files/.
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { writeSet, writeIndex } from './lib.mjs';

const here = new URL('.', import.meta.url).pathname;
const PARTS = [
  ['apps', 'apps-a.mjs'], ['apps', 'apps-b.mjs'],
  ['ui', 'ui-a.mjs'], ['ui', 'ui-b.mjs'], ['ui', 'ui-c.mjs'],
  ['files', 'files.mjs'],
];

let failed = 0;
for (const [dir, file] of PARTS) {
  if (!existsSync(join(here, file))) continue;
  try {
    const mod = await import(`./${file}`);
    writeSet(dir, mod.ICONS);
  } catch (err) {
    failed++;
    console.error(`${file}: ${err.message}`);
  }
}
for (const dir of ['apps', 'ui', 'files']) console.log(`${dir}/index.json: ${writeIndex(dir).length} names`);
process.exitCode = failed ? 1 : 0;
