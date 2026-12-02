const { PassThrough, Writable } = require('node:stream');

// The archive is written here and read by tar 8 as its `input`. The stream
// finishes when the extraction does, so a pipeline waits for the files.
class Extraction extends Writable {
  constructor(extract, options) {
    super();
    this.archive = new PassThrough();
    this.extracted = extract({ ...options, input: this.archive });
    // An archive tar refuses fails the stream at once, not at its end.
    this.extracted.catch((error) => this.destroy(error));
  }

  _write(chunk, _encoding, callback) {
    if (this.archive.write(chunk)) {
      callback();
    } else {
      this.archive.once('drain', callback);
    }
  }

  _final(callback) {
    this.archive.end();
    this.extracted.then(() => callback(), callback);
  }

  _destroy(error, callback) {
    this.archive.destroy(error ?? undefined);
    callback(error);
  }
}

// node-gyp 12 calls tar.extract in two ways: awaited with a `file`, and as the
// last stream of a pipeline for a downloaded tarball. tar 8 has the first; the
// second became the `input` option. Any other call is refused, so a future
// consumer cannot silently depend on a form this adapter does not have.
function extractWith(extract) {
  return (options, ...rest) => {
    if (!options || typeof options !== 'object' || rest.length > 0) {
      throw new TypeError('Unsupported tar.extract call');
    }
    if ('input' in options || 'sync' in options) {
      throw new TypeError('Unsupported tar.extract option');
    }
    return typeof options.file === 'string'
      ? extract(options)
      : new Extraction(extract, options);
  };
}

module.exports = { extractWith };
