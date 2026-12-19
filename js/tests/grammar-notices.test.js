import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { it } from 'test-anywhere';

import {
  readNotices,
  renderNotices,
} from '../../experiments/issue-57-session/notice-bundle.mjs';

const directory = new URL('../../data/grammars/', import.meta.url);
const read = (file) => readFileSync(new URL(file, directory));
const bundle = read('NOTICE').toString('utf8');
const notices = readNotices(bundle);
const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');
function digest(file) {
  assert.ok(notices.has(file), `Missing attribution for ${file}`);
  return hash(notices.get(file));
}
const { sources } = JSON.parse(read('catalog.json'));
const artifact = (entry, name = entry.license) =>
  entry.artifacts.find((part) => part.name === name);

it('ships the Unlicense for original work alongside pinned source notices', () => {
  assert.deepEqual(read('LICENSE'), read('../../LICENSE'));
  assert.equal(renderNotices(notices), bundle);
  assert.match(notices.get('wat/LICENSE'), /Renata Hodovan/u);
  assert.match(notices.get('jvm/LICENSE'), /Jon Meyer/u);
  for (const entry of sources) {
    assert.match(artifact(entry).sha256, /^[a-f0-9]{64}$/u);
    const folder = {
      cpp: 'cpp',
      cil: 'cil',
      csharp: 'csharp',
      matlab: 'matlab',
      fortran: 'fortran',
      php: 'php',
      d: 'd',
      dart: 'dart',
      gml: 'gml',
      julia: 'julia',
      nasm: 'nasm',
      scala: 'scala',
      perl: 'perl',
      bash: 'bash',
      ruby: 'ruby',
      vb: 'vb',
      swift: 'swift',
      kotlin: 'kotlin',
      r: 'r',
      lua: 'lua',
      sql: 'sql',
      'native-go': 'go',
      arm64: 'gnu-asm',
      gas: 'gnu-asm',
    }[entry.id];
    if (folder) {
      assert.equal(
        digest(`${folder}/LICENSE`),
        artifact(entry).sha256,
        entry.id
      );
    }
    if (entry.id === 'nim') {
      assert.equal(digest('nim/LICENSE.txt'), artifact(entry).sha256);
    }
    if (entry.id === 'gml') {
      assert.equal(
        digest('gml/PEGJS-LICENSE'),
        artifact(entry, 'PEGJS-LICENSE').sha256
      );
    }
  }
});

it('preserves the upstream notices for every imported native grammar', () => {
  const vendor = '../../vendor/meta-language-grammar/';
  const meta = JSON.parse(read(`${vendor}SOURCE.json`));
  const index = JSON.parse(read('native/sources.json'));
  assert.equal(index.revision, meta.revision);
  assert.equal(index.repository, meta.repository);
  assert.equal(index.sources.length, 14);
  for (const source of index.sources) {
    const path = `src/data/native-grammars/${source.language}.lino`;
    assert.equal(hash(read(vendor + path)), meta.files[path].upstreamSha256);
    assert.equal(digest(`native/${source.licenseFile}`), source.licenseSha256);
  }
  for (const entry of sources.filter(({ format }) => format === 'links')) {
    const pin = index.sources.find(
      ({ language }) => language === entry.language
    );
    assert.equal(artifact(entry).sha256, pin.licenseSha256);
    assert.ok(artifact(entry).url.endsWith(`/${pin.licenseFile}`));
    const registry = artifact(entry, 'grammar-sources.json');
    if (registry) {
      assert.equal(registry.sha256, index.registrySha256);
    }
  }
});
