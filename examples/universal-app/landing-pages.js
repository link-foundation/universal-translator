// The release, desktop and preview builds share the same static HTML. Emit
// content and links for visitors without JS, using the actual translator.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { join } from 'node:path';
import { createGrammarTranslator } from '../../js/src/translator.js';
import { languageEntries } from './src/languages.js';
import { brandFor, targetPath, targetSample } from './src/targets.js';

const escape = (text) =>
  text
    .replaceAll('&', '&amp;')
    .replaceAll('<', '&lt;')
    .replaceAll('>', '&gt;')
    .replaceAll('"', '&quot;');
const site = 'Universal Translator';

export function renderPages(template, origin) {
  const translator = createGrammarTranslator();
  const entries = languageEntries(translator);
  const links = entries
    .map(
      ({ id, label }) =>
        `<li><a href="${targetPath(id)}">${escape(label)}</a></li>`
    )
    .join('\n');
  const pages = new Map();
  function add(entry) {
    const path = entry ? targetPath(entry.id) : '';
    const url = new URL(path, origin).href;
    const title = entry ? `Translate to ${entry.label} · ${site}` : site;
    const description = entry
      ? `Translate code to ${entry.label} in your browser. Compare the source, ${entry.label} translation, typed meta language and execution output.`
      : 'Translate programs, functions, statements and expressions between programming and natural languages. Compare the code, typed meta language and output.';
    const brand = entry && brandFor(entry);
    const image = new URL(brand?.image ?? 'favicon.svg', origin).href;
    const data = {
      '@context': 'https://schema.org',
      '@type': 'WebApplication',
      name: title,
      description,
      url,
      image,
      applicationCategory: 'DeveloperApplication',
      operatingSystem: 'Any',
      isAccessibleForFree: true,
    };
    const head = `<title>${escape(title)}</title>
    <link rel="canonical" href="${escape(url)}">
    <meta name="description" content="${escape(description)}">
    <meta property="og:type" content="website">
    <meta property="og:site_name" content="${site}">
    <meta property="og:title" content="${escape(title)}">
    <meta property="og:description" content="${escape(description)}">
    <meta property="og:url" content="${escape(url)}">
    <meta property="og:image" content="${escape(image)}">
    <meta name="twitter:card" content="summary">
    <script type="application/ld+json">${JSON.stringify(data).replaceAll('<', '\\u003c')}</script>`;
    const content = entry
      ? `<h1>Translate to ${escape(entry.label)}</h1>
      <p>${escape(description)}</p>
      <h2>JavaScript</h2><pre><code>${escape(targetSample)}</code></pre>
      <h2>${escape(entry.label)}</h2><pre><code>${escape(translator.translate(targetSample, 'javascript', entry.id))}</code></pre>
      <a href="../../">${site}</a>`
      : `<h1>${site}</h1><p>${escape(description)}</p><nav><ul>${links}</ul></nav>`;
    // Vite leaves ./ URLs for desktop and preview. Preserve absolute Pages URLs.
    const html = entry
      ? template.replaceAll(/((?:src|href)=")\.\//gu, '$1../../')
      : template;
    pages.set(
      path,
      html
        .replace(/<meta\s+name="description"[^>]*>/u, '')
        .replace(/<title>[^<]*<\/title>/u, () => head)
        .replace(
          '<div id="root"></div>',
          () => `<div id="root"><main class="panel">${content}</main></div>`
        )
    );
  }
  add();
  entries.forEach(add);
  return pages;
}

export async function writePages(dir, origin) {
  const pages = renderPages(
    await readFile(join(dir, 'index.html'), 'utf8'),
    origin
  );
  const urls = [];
  for (const [path, html] of pages) {
    const directory = join(dir, path);
    await mkdir(directory, { recursive: true });
    await writeFile(join(directory, 'index.html'), html);
    urls.push(`<url><loc>${escape(new URL(path, origin).href)}</loc></url>`);
  }
  await writeFile(
    join(dir, 'sitemap.xml'),
    `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">
${urls.join('\n')}
</urlset>\n`
  );
  await writeFile(
    join(dir, 'robots.txt'),
    `User-agent: *\nAllow: /\nSitemap: ${new URL('sitemap.xml', origin).href}\n`
  );
}
