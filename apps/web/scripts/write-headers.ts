/** Post-build step: writes out/_headers for the static export (see headers.ts). */
import { readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { join, relative } from 'node:path';
import {
  PAGE_THIRD_PARTY,
  buildHeadersFile,
  inlineScriptHashes,
  routeForHtmlFile,
  type Page,
} from './headers.ts';

const outDir = join(import.meta.dirname, '..', 'out');

const htmlFiles = readdirSync(outDir, { recursive: true, encoding: 'utf8' })
  .filter((file) => file.endsWith('.html'))
  .map((file) => relative(outDir, join(outDir, file)));

const pages: Page[] = [];
let notFoundScriptHashes: string[] | undefined;
for (const file of htmlFiles) {
  const scriptHashes = inlineScriptHashes(readFileSync(join(outDir, file), 'utf8'));
  const route = routeForHtmlFile(file);
  if (route === null) notFoundScriptHashes = scriptHashes;
  else pages.push({ route, scriptHashes, thirdParty: PAGE_THIRD_PARTY[route] ?? [] });
}
if (!notFoundScriptHashes) throw new Error('out/404.html is missing');

writeFileSync(join(outDir, '_headers'), buildHeadersFile(pages, notFoundScriptHashes));
console.log(`wrote out/_headers for ${pages.length} pages + the 404 page`);
