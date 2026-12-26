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

  it('hydrates a cold cache with bounded concurrent downloads', async () => {
    await fixture(async ({ root, bytes, manifest }) => {
      const entry = manifest.files['src/example.js'];
      for (let index = 0; index < 6; index += 1) {
        manifest.files[`src/example-${index}.js`] = entry;
      }
      await writeFile(join(root, 'SOURCE.json'), JSON.stringify(manifest));

      let active = 0;
      let peak = 0;
      const firstBatch = Promise.withResolvers();
      const deadline = setTimeout(firstBatch.resolve, 1000);
      try {
        await materializeMetaLanguage({
          root,
          fetchSource: async () => {
            active += 1;
            peak = Math.max(peak, active);
            if (active === 4) {
              firstBatch.resolve();
            }
            await firstBatch.promise;
            active -= 1;
            return { ok: true, arrayBuffer: async () => bytes };
          },
        });
      } finally {
        clearTimeout(deadline);
      }

      assert.equal(peak, 4);
      await materializeMetaLanguage({ root, check: true });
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

  it('preserves explicit revision updates and records the reviewed source digests', async () => {
    await fixture(async ({ root, bytes, manifest }) => {
      await mkdir(join(root, 'src'));
      await writeFile(join(root, 'src/example.js'), bytes);
      const revision = 'b'.repeat(40);
      const replacement = Buffer.from('export const answer = 43;\n');
      await assert.rejects(
        materializeMetaLanguage({ root, revision, check: true }),
        /Cannot update/
      );
      await assert.rejects(
        materializeMetaLanguage({
          root,
          revision,
          fetchSource: async () => ({ ok: false, status: 404 }),
        }),
        /HTTP 404/
      );
      assert.deepEqual(
        JSON.parse(await readFile(join(root, 'SOURCE.json'), 'utf8')),
        manifest
      );
      await materializeMetaLanguage({
        root,
        revision,
        fetchSource: async (url) => {
          assert.ok(url.includes(`/${revision}/js/src/example.js`));
          return { ok: true, arrayBuffer: async () => replacement };
        },
      });
      const updated = JSON.parse(
        await readFile(join(root, 'SOURCE.json'), 'utf8')
      );
      assert.equal(updated.revision, revision);
      assert.deepEqual(updated.files['src/example.js'], {
        upstreamSha256: hash(replacement),
        sha256: hash(replacement),
      });
      await materializeMetaLanguage({ root, check: true });
      assert.deepEqual(
        await readFile(join(root, 'src/example.js')),
        replacement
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

describe('upstream grammar download recovery', () => {
  it('respects rate limits before retrying the same pinned source', async () => {
    await fixture(async ({ root, bytes }) => {
      const waits = [];
      const trace = [];
      const responses = [
        new globalThis.Response(null, {
          status: 429,
          headers: { 'Retry-After': '12' },
        }),
        new globalThis.Response(null, { status: 429 }),
        new globalThis.Response(bytes),
      ];
      await materializeMetaLanguage({
        root,
        fetchSource: async () => responses.shift(),
        sleepFn: (ms) => waits.push(ms),
        trace: (line) => trace.push(line),
      });
      assert.deepEqual(waits, [12000, 20000]);
      assert.match(trace.join('\n'), /429.*example\.js.*12000/);
      await materializeMetaLanguage({ root, check: true });
    });
  });

  it('fails without an early retry when a server requests a longer pause', async () => {
    await fixture(async ({ root }) => {
      let requests = 0;
      await assert.rejects(
        materializeMetaLanguage({
          root,
          fetchSource: async () => {
            requests++;
            return new globalThis.Response(null, {
              status: 429,
              headers: { 'Retry-After': '3600' },
            });
          },
        }),
        /HTTP 429/
      );
      assert.equal(requests, 1);
    });
  });

  it('retries a reset while downloading pinned upstream bytes', async () => {
    await fixture(async ({ root, bytes }) => {
      let downloads = 0;
      const fetchSource = async () => {
        downloads += 1;
        if (downloads === 1) {
          throw new TypeError('fetch failed', {
            cause: Object.assign(new Error('read ECONNRESET'), {
              code: 'ECONNRESET',
            }),
          });
        }
        return { ok: true, arrayBuffer: async () => bytes };
      };
      await materializeMetaLanguage({ root, fetchSource });
      await materializeMetaLanguage({ root, check: true });
      assert.equal(downloads, 2);
    });
  });
});

describe('pinned grammar mirror', () => {
  it('repairs only changed cache entries when raw GitHub returns a bare 403', async () => {
    await fixture(async ({ root, bytes, manifest }) => {
      const changed = 'src/grammar-emitters/lark.js';
      manifest.files[changed] = manifest.files['src/example.js'];
      await writeFile(join(root, 'SOURCE.json'), JSON.stringify(manifest));
      await mkdir(join(root, 'src/grammar-emitters'), { recursive: true });
      await writeFile(join(root, 'src/example.js'), bytes);
      await writeFile(join(root, changed), 'old');
      const urls = [];
      await materializeMetaLanguage({
        root,
        fetchSource: async (url) => {
          urls.push(url);
          return url.startsWith('https://cdn.jsdelivr.net/')
            ? new globalThis.Response(bytes)
            : new globalThis.Response(null, { status: 403 });
        },
      });
      assert.deepEqual(urls, [
        `https://raw.githubusercontent.com/link-foundation/meta-language/${manifest.revision}/js/${changed}`,
        `https://cdn.jsdelivr.net/gh/link-foundation/meta-language@${manifest.revision}/js/${changed}`,
      ]);
      await materializeMetaLanguage({ root, check: true });
    });
  });

  it('honors a 403 with a server-requested pause', async () => {
    await fixture(async ({ root }) => {
      let attempts = 0;
      await assert.rejects(
        materializeMetaLanguage({
          root,
          fetchSource: async () => {
            attempts++;
            return new globalThis.Response(null, {
              status: 403,
              headers: { 'Retry-After': '60' },
            });
          },
        }),
        /HTTP 403/u
      );
      assert.equal(attempts, 1);
    });
  });

  it('recovers from persistent HTTP 503 on the same commit and verifies offline', async () => {
    await fixture(async ({ root, bytes, manifest }) => {
      const urls = [];
      const fetchSource = async (url) => {
        urls.push(url);
        return new globalThis.Response(bytes, {
          status: url.startsWith('https://cdn.jsdelivr.net/') ? 200 : 503,
        });
      };
      await materializeMetaLanguage({ root, fetchSource, sleepFn: () => {} });
      assert.deepEqual(urls, [
        ...Array(3).fill(
          `https://raw.githubusercontent.com/link-foundation/meta-language/${manifest.revision}/js/src/example.js`
        ),
        `https://cdn.jsdelivr.net/gh/link-foundation/meta-language@${manifest.revision}/js/src/example.js`,
      ]);
      await materializeMetaLanguage({ root, check: true });
    });
  });

  it('never trusts mirror bytes during updates or on a checksum mismatch', async () => {
    await fixture(async ({ root }) => {
      await mkdir(join(root, 'src'));
      await writeFile(join(root, 'src/example.js'), 'original');
      let mirrors = 0;
      const fetchSource = async (url) => {
        if (url.startsWith('https://cdn.jsdelivr.net/')) {
          mirrors++;
          return new globalThis.Response('changed');
        }
        return new globalThis.Response(null, { status: 503 });
      };
      const options = { root, fetchSource, sleepFn: () => {} };
      await assert.rejects(
        materializeMetaLanguage({ ...options, revision: 'b'.repeat(40) }),
        /HTTP 503/u
      );
      assert.equal(mirrors, 0);
      await assert.rejects(
        materializeMetaLanguage(options),
        /Upstream digest mismatch/u
      );
      assert.equal(mirrors, 1);
      assert.equal(
        await readFile(join(root, 'src/example.js'), 'utf8'),
        'original'
      );
    });
  });
});
