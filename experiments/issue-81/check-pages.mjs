// Check the Vite config hook without compiling the editor or creating a dist.
import { mkdtemp, copyFile, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import assert from 'node:assert/strict';
import { loadConfigFromFile } from '../../examples/universal-app/node_modules/vite/dist/node/index.js';

const app = fileURLToPath(
  new URL('../../examples/universal-app/', import.meta.url)
);
const dir = await mkdtemp(join(tmpdir(), 'ut-pages-'));
try {
  const { config } = await loadConfigFromFile(
    { command: 'build', mode: 'production' },
    join(app, 'vite.config.js')
  );
  const plugin = config.plugins.find(
    (item) => item.name === 'translator-landing-pages'
  );
  await copyFile(join(app, 'index.html'), join(dir, 'index.html'));
  await plugin.writeBundle({ dir });
  const sitemap = await readFile(join(dir, 'sitemap.xml'), 'utf8');
  const urls = [...sitemap.matchAll(/<loc>(.*?)<\/loc>/gu)].map(
    (match) => match[1]
  );
  assert.ok(urls.length > 1);
  for (const url of urls) {
    const path = new URL(url).pathname.match(/to\/[\w-]+\/$/u)?.[0] ?? '';
    const html = await readFile(join(dir, path, 'index.html'), 'utf8');
    assert.ok(html.includes(`rel="canonical" href="${url}"`));
  }
  console.log('Verified Vite-generated pages and sitemap URLs', urls.length);
} finally {
  await rm(dir, { recursive: true, force: true });
}
