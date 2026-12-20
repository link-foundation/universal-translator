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
];
const read = (path) =>
  readFileSync(new URL(`../../${path}`, import.meta.url), 'utf8');

describe('closed TypeScript declaration surfaces through Links', () => {
  for (const path of paths) {
    it(`reconstructs every byte of ${path} through Rust`, () => {
      const row = auditSource(path, read(path), translator);
      expect(row.status).toBe('roundtrip');
      expect(row.profile).toBe('declaration-module');
      const rust = translateDeclarations(read(path));
      expect(rust.output).toContain('pub struct ');
      const returned = translateDeclarations(rust.output, 'rust');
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
