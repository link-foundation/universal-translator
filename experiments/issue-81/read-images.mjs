// Run after installing the app dependencies. Optional argument points to
// a local cache containing eng.traineddata.gz for offline reproduction.
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import { readImage } from '../../examples/universal-app/src/recognize-image.js';

const require = createRequire(
  new URL('../../examples/universal-app/package.json', import.meta.url)
);
const { createWorker } = require('tesseract.js');
const langPath = process.argv[2];
for (const name of ['python.jpg', 'pointers.png']) {
  const file = new URL(
    `../../dev/log/issues/79/pulls/82/${name}`,
    import.meta.url
  );
  console.log(name);
  console.log(
    await readImage(
      fileURLToPath(file),
      (language) =>
        createWorker(language, 1, { langPath, cacheMethod: 'none' }),
      process.env.DEBUG
        ? (blocks) =>
            console.error(
              JSON.stringify(
                blocks.flatMap((b) =>
                  b.paragraphs.flatMap((p) =>
                    p.lines.map((l) =>
                      l.words.map((w) => [w.text, w.bbox.x0, w.bbox.x1])
                    )
                  )
                )
              )
            )
        : undefined
    )
  );
}
