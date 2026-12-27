// Exercise the same whole programs in the support diagnostics and in the
// strict read-back gate. A correctly diagnosed refusal still leaves a gap.
import { readdirSync, readFileSync } from 'node:fs';
import { extname } from 'node:path';
import {
  extensions,
  programFiles,
} from '../../examples/programs/native-programs.mjs';

export function wholePrograms() {
  const languages = new Map(
    Object.entries(extensions).map(([id, suffix]) => [suffix, id])
  );
  function supplementary(directory) {
    return readdirSync(`examples/programs/${directory}`).flatMap((name) => {
      const language = languages.get(extname(name));
      const file = `${directory}/${name}`;
      return language
        ? [{ file, path: `examples/programs/${file}`, language }]
        : [];
    });
  }
  const programs = [
    ...programFiles(),
    ...supplementary('collections'),
    ...supplementary('library'),
  ].map(({ file, path, language }) => ({
    file,
    source: readFileSync(path, 'utf8'),
    language,
  }));
  programs.push(
    {
      file: 'SQL selection',
      source: '-- Selection\nSELECT age FROM people;',
      language: 'sql',
    },
    {
      file: 'LINQ selection',
      source: 'from person in people select person.Name;',
      language: 'csharp',
    }
  );
  return programs;
}
