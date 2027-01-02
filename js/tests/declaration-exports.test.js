import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'test-anywhere';
import { translateDeclarations } from '../../experiments/issue-57-session/declaration-exports.mjs';
import { auditSource } from '../../experiments/issue-57-session/source-roundtrip.mjs';
import { createGrammarTranslator } from '../src/translator.js';

const translator = createGrammarTranslator();
const paths = [
  'js/src/formal/languages.d.ts',
  'js/src/translation/concrete-syntax.d.ts',
  'js/src/grammar/tree-sitter-data.d.ts',
  'js/src/grammar/tree-sitter-coverage.d.ts',
  'js/src/grammar/tree-sitter-syntax.d.ts',
  'js/src/questions/lookup.d.ts',
];
const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('resolved TypeScript declaration surfaces through Links', () => {
  for (const path of paths) {
    it(`reconstructs every byte of ${path} through Rust`, () => {
      const row = auditSource(path, read(path), translator);
      expect(row.status).toBe('roundtrip');
      expect(row.profile).toBe('declaration-module');
      const rust = translateDeclarations(read(path), 'typescript', path);
      expect(rust.output).toContain(
        path === paths[4] ? 'pub trait Functions' : 'pub struct '
      );
      const returned = translateDeclarations(rust.output, 'rust', path);
      expect(returned.meta).toBe(rust.meta);
      expect(returned.output).toBe(read(path));
    });
  }

  it('checks enum spelling and distinguishes a changed optional field', () => {
    const { output, meta } = translateDeclarations(read(paths[1]));
    expect(
      translateDeclarations(output.replace('=> "Token"', '=> "Word"'), 'rust')
    ).toBeUndefined();
    const required = translateDeclarations(
      output.replace('concept: Option<String>', 'concept: String'),
      'rust'
    );
    expect(required.meta).not.toBe(meta);
    expect(required.output).toContain('concept: string;');
  });

  it('keeps unresolved names, collisions, unmodeled modifiers and executable code blocked', () => {
    for (const input of [
      'export declare const unseen: Missing;\n',
      'export declare const object: Record<string, any>;\n',
      'export declare const aB: string;\nexport declare const a_b: number;\n',
      'export interface A {\n  readonly name: string;\n}\n',
      'export interface A {\n  self: A;\n}\n',
      'export interface String {\n  name: string;\n}\n',
      'export const id = 1;\n',
    ]) {
      expect(auditSource('test.d.ts', input, translator).status).toBe(
        'blocked'
      );
    }
  });
});

describe('linked declaration signatures', () => {
  const coverage = paths[3];
  const syntax = paths[4];
  it('models every overlap in a three-way structural union and retains insertion order', () => {
    const source = read(coverage);
    const rust = translateDeclarations(source, 'typescript', coverage);
    expect(rust.output).toContain('Both { concept: String, surface: String }');
    for (const label of [
      'SyntaxRole',
      'ConceptAndSyntaxRole',
      'SurfaceAndSyntaxRole',
      'ConceptAndSurfaceAndSyntaxRole',
    ]) {
      expect(rust.output).toContain(`    ${label} {`);
    }
    for (const changed of [
      rust.output.replace('ConceptAndSyntaxRole {', 'ConceptAndSurface {'),
      rust.output.replace(
        'Both { concept: String, surface: String }',
        'Both { concept: String }'
      ),
      rust.output.replace(
        'self.0.push((key, value))',
        'self.0.insert(0,(key, value))'
      ),
      rust.output.replace('tree_sitter_data', 'tree_sitter_missing'),
    ]) {
      expect(translateDeclarations(changed, 'rust', coverage)).toBeUndefined();
    }
    for (const changed of [
      source.replace('surface: string }', 'surface?: string }'),
      source.replace('surface: string }', 'both: string }'),
      source.replace('surface: string }', 'concept: string }'),
      source.replace('surface: string }', 'surface: number }'),
      source.replace('Map<', 'WeakMap<'),
    ]) {
      expect(
        translateDeclarations(changed, 'typescript', coverage)
      ).toBeUndefined();
    }
  });
  it('resolves dependency APIs with no runtime import or alias fallback', () => {
    const source = read(syntax);
    expect(translateDeclarations(source)).toBeUndefined();
    for (const changed of [
      source.replace('import type', 'import'),
      source.replace('{ Parser }', '{ Tree as Parser }'),
      source.replaceAll('Parser', 'MissingParser'),
      source.replaceAll('TreeSitterGrammarData', 'OtherData'),
      source.replace('./tree-sitter-data.d.ts', './wrong.d.ts'),
      source.replace('read(source', 'read?(source'),
      source.replace(
        'read(source: string): ConcreteSyntax',
        'read(source: string)'
      ),
      source.replace('parser: Parser', 'parser: string'),
      source.replace(
        'read(source: string): ConcreteSyntax',
        'read(source: string): Parser'
      ),
    ]) {
      expect(
        translateDeclarations(changed, 'typescript', syntax)
      ).toBeUndefined();
    }
    for (const load of [
      (path) =>
        path === coverage
          ? read(coverage).replaceAll(
              'tree-sitter-data.',
              'tree-sitter-coverage.'
            )
          : read(path),
      (path) =>
        path === 'node_modules/web-tree-sitter/package.json'
          ? '{}'
          : read(path),
      (path) =>
        path === 'node_modules/web-tree-sitter/web-tree-sitter.d.ts'
          ? ''
          : read(path),
    ]) {
      expect(
        translateDeclarations(source, 'typescript', syntax, load)
      ).toBeUndefined();
    }
  });
  it('resolves a shared dependency once in each translation and refuses an unavailable module', () => {
    const source = read(syntax);
    const reads = [];
    const load = (path) => {
      reads.push(path);
      return read(path);
    };
    const rust = translateDeclarations(source, 'typescript', syntax, load);
    expect(reads.filter((path) => path === paths[2]).length).toBe(1);
    expect(
      translateDeclarations(rust.output, 'rust', syntax, load).output
    ).toBe(source);
    expect(reads.filter((path) => path === paths[2]).length).toBe(2);
    expect(
      translateDeclarations(
        source.replaceAll('./tree-sitter-data.', './unknown-module.'),
        'typescript',
        syntax
      )
    ).toBeUndefined();
  });

  it('keeps type-only dependencies, optional mapping and returned methods distinct', () => {
    const rust = translateDeclarations(read(syntax), 'typescript', syntax);
    expect(rust.output).toContain('parser: Self::Parser');
    expect(rust.output).toContain(
      'fn write(&self, syntax: ConcreteSyntax) -> String;'
    );
    const changed = translateDeclarations(
      rust.output.replace('Option<TreeSitterMapping>', 'TreeSitterMapping'),
      'rust',
      syntax
    );
    expect(changed.output).toBe(read(syntax).replace('mapping?:', 'mapping:'));
    expect(changed.meta).not.toBe(rust.meta);
    expect(
      translateDeclarations(
        rust.output.replace('Functions: WebTreeSitterTypes', 'Functions'),
        'rust',
        syntax
      )
    ).toBeUndefined();
  });
  it('generalizes to different fields and method records', () => {
    const source = `export type Lookup = Map<
  string,
  { keyName: string } | { label: string }
>;

export declare function createLookupAccessor(
  entries?: Lookup
): {
  size(): number;
  get(index: string): string;
};
`;
    const rust = translateDeclarations(source);
    expect(rust.output).toContain('Both { key_name: String, label: String }');
    expect(rust.output).toContain('fn size(&self) -> f64;');
    expect(translateDeclarations(rust.output, 'rust').output).toBe(source);
  });
});

it('preserves named string unions, field documentation and optional references', () => {
  const input = `export type Color = 'red' | 'blue';

export interface Palette {
  /** Use the named variant. */
  primary?: Color;
}
`;
  const { output, meta } = translateDeclarations(input);
  expect(output).toContain('pub type Color = Tags1;');
  expect(output).toContain('/// Use the named variant.');
  expect(output).toContain('pub primary: Option<Color>');
  const edited = translateDeclarations(
    output.replace('named variant', 'preferred color'),
    'rust'
  );
  expect(edited.meta).not.toBe(meta);
  expect(edited.output).toBe(input.replace('named variant', 'preferred color'));
  for (const invalid of [
    input.replace("'blue'", "'Red'"),
    input.replace("'blue'", 'false'),
    input.replace('primary?: Color', 'primary?: Missing'),
    input.replace('type Color', 'type Tags1'),
  ]) {
    expect(translateDeclarations(invalid)).toBeUndefined();
  }
  expect(
    translateDeclarations(output.replace('= Tags1;', '= Tags2;'), 'rust')
  ).toBeUndefined();
});
