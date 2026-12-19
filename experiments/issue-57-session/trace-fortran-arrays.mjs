import { readFileSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { createTranslator, formatMeta } from '../../js/src/index.js';

const source = readFileSync(
  new URL(
    '../../examples/programs/collections/numeric-array-assumed-shape.js',
    import.meta.url
  ),
  'utf8'
);

const [outputDirectory] = process.argv.slice(2);
if (!outputDirectory) {
  throw new Error('Provide an existing output directory');
}
const translator = createTranslator();
const original = translator.toMeta(source, 'javascript');
const written = translator.fromMeta(original, 'fortran');
const independent = written
  .replace('dimension(:) :: values', 'dimension(:), intent(in) :: values')
  .replace(', dimension(:) :: items', ', intent(in) :: items(:)');
writeFileSync(join(outputDirectory, 'source.lino'), formatMeta(original));
writeFileSync(join(outputDirectory, 'written.f90'), written);
writeFileSync(join(outputDirectory, 'independent.f90'), independent);
writeFileSync(
  join(outputDirectory, 'read-back.lino'),
  formatMeta(translator.toMeta(independent, 'fortran'))
);
