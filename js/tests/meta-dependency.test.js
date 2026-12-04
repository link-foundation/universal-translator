import { describe, it } from 'test-anywhere';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { mkdtemp, mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { materializeMetaLanguage } from '../../scripts/update-meta-grammar.mjs';

const hash = (bytes) => createHash('sha256').update(bytes).digest('hex');

async function fixture(run) {
  const root = await mkdtemp(join(tmpdir(), 'meta-dependency-'));
  const bytes = Buffer.from('export const answer = 42;\n');
  const manifest = {
    repository: 'https://github.com/link-foundation/meta-language',
    revision: 'a'.repeat(40),
    files: {
      'src/example.js': { upstreamSha256: hash(bytes), sha256: hash(bytes) },
    },
  };
  await writeFile(join(root, 'SOURCE.json'), JSON.stringify(manifest));
  try {
    await run({ root, bytes, manifest });
  } finally {
    await rm(root, { recursive: true, force: true });
  }
}

describe('pinned Meta Language dependency', () => {
  it('hydrates absent files, then verifies them offline without another download', async () => {
    await fixture(async ({ root, bytes }) => {
      let downloads = 0;
      const fetchSource = async (url) => {
        assert.ok(url.endsWith(`${'a'.repeat(40)}/js/src/example.js`));
        downloads += 1;
        return { ok: true, arrayBuffer: async () => bytes };
      };
      await assert.rejects(
        materializeMetaLanguage({ root, check: true }),
        /Missing/
      );
      await materializeMetaLanguage({ root, fetchSource });
      await materializeMetaLanguage({ root, fetchSource });
      await materializeMetaLanguage({ root, check: true });
      assert.equal(downloads, 1);
      assert.deepEqual(await readFile(join(root, 'src/example.js')), bytes);
    });
  });

  it('rejects tampered bytes and unsuccessful responses without replacing a file', async () => {
    await fixture(async ({ root }) => {
      await mkdir(join(root, 'src'));
      await writeFile(join(root, 'src/example.js'), 'previous');
      await assert.rejects(
        materializeMetaLanguage({
          root,
          fetchSource: async () => ({ ok: false, status: 404 }),
        }),
        /HTTP 404/
      );
      await assert.rejects(
        materializeMetaLanguage({
          root,
          fetchSource: async () => ({
            ok: true,
            arrayBuffer: async () => Buffer.from('modified'),
          }),
        }),
        /Upstream digest mismatch/
      );
      assert.equal(
        await readFile(join(root, 'src/example.js'), 'utf8'),
        'previous'
      );
    });
  });

  it('rejects a patch digest mismatch and paths outside the dependency', async () => {
    await fixture(async ({ root, bytes, manifest }) => {
      manifest.files['src/example.js'].sha256 = '0'.repeat(64);
      await writeFile(join(root, 'SOURCE.json'), JSON.stringify(manifest));
      await assert.rejects(
        materializeMetaLanguage({
          root,
          fetchSource: async () => ({
            ok: true,
            arrayBuffer: async () => bytes,
          }),
        }),
        /Patched digest mismatch/
      );
      manifest.files = { '../escape.js': { sha256: hash(bytes) } };
      await writeFile(join(root, 'SOURCE.json'), JSON.stringify(manifest));
      await assert.rejects(
        materializeMetaLanguage({ root }),
        /Invalid dependency path/
      );
    });
  });
});
