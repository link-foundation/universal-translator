import assert from 'node:assert/strict';
import { Readable } from 'node:stream';
import { pipeline } from 'node:stream/promises';
import { describe, it } from 'test-anywhere';
import adapter from '../../examples/universal-app/compat/node-gyp-tar/extraction.cjs';

const { extractWith } = adapter;

// tar 8's extract as the adapter uses it: the archive is the `input` option,
// an async iterable of chunks, and the promise settles when the files are out.
function fakeTar({ failAt = Infinity, delay = 0 } = {}) {
  const calls = [];
  const extract = async (options) => {
    const call = { options, bytes: 0, done: false };
    calls.push(call);
    if (options.input) {
      for await (const chunk of options.input) {
        call.bytes += chunk.length;
        if (call.bytes >= failAt) {
          throw new Error('invalid archive');
        }
      }
    }
    await new Promise((resolve) => setTimeout(resolve, delay));
    call.done = true;
  };
  return { extract, calls };
}

const chunks = (count, size) =>
  Readable.from(
    Array.from({ length: count }, () => Buffer.alloc(size, 1)),
    { objectMode: false }
  );

describe('node-gyp tar 8 adapter', () => {
  it('passes a tarball on disk to tar as it is', async () => {
    const { extract, calls } = fakeTar();
    const options = { file: 'headers.tar.gz', strip: 1, cwd: 'out' };
    await extractWith(extract)(options);
    assert.equal(calls.length, 1);
    assert.equal(calls[0].options, options);
    assert.equal(calls[0].done, true);
  });

  it('ends a pipeline when the files are extracted, not before', async () => {
    const { extract, calls } = fakeTar({ delay: 20 });
    const onwarn = () => {};
    await pipeline(
      chunks(40, 64 * 1024),
      extractWith(extract)({ strip: 1, cwd: 'out', onwarn })
    );
    assert.equal(calls.length, 1);
    const [{ options, bytes, done }] = calls;
    assert.equal(bytes, 40 * 64 * 1024);
    assert.equal(done, true);
    assert.deepEqual(
      { strip: options.strip, cwd: options.cwd, onwarn: options.onwarn },
      { strip: 1, cwd: 'out', onwarn }
    );
  });

  it('fails the pipeline with the error of the extraction', async () => {
    const { extract } = fakeTar({ failAt: 3 * 64 * 1024 });
    await assert.rejects(
      pipeline(chunks(40, 64 * 1024), extractWith(extract)({ cwd: 'out' })),
      /invalid archive/
    );
  });

  it('fails the extraction when the download fails', async () => {
    const { extract, calls } = fakeTar();
    const download = new Readable({
      read() {
        this.push(Buffer.alloc(16, 1));
        this.destroy(new Error('connection lost'));
      },
    });
    await assert.rejects(
      pipeline(download, extractWith(extract)({ cwd: 'out' })),
      /connection lost/
    );
    assert.equal(calls[0].done, false);
  });

  it('refuses a call node-gyp does not make', () => {
    const { extract, calls } = fakeTar();
    const adapted = extractWith(extract);
    assert.throws(() => adapted(), /Unsupported tar.extract call/);
    assert.throws(
      () => adapted({ cwd: 'out' }, ['only/this']),
      /Unsupported tar.extract call/
    );
    assert.throws(
      () => adapted({ cwd: 'out' }, () => {}),
      /Unsupported tar.extract call/
    );
    assert.throws(
      () => adapted({ file: 'a.tar', sync: true }),
      /Unsupported tar.extract option/
    );
    assert.throws(
      () => adapted({ input: [], cwd: 'out' }),
      /Unsupported tar.extract option/
    );
    assert.equal(calls.length, 0);
  });
});
