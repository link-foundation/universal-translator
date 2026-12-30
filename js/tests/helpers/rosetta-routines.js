import assert from 'node:assert/strict';
import { translationOnly } from '../translation-only.js';
import { readFileSync } from 'node:fs';
import { runInNewContext } from 'node:vm';
import { javascriptEngine } from '../../../scripts/check-rosetta.mjs';

const engine = javascriptEngine();

// Execute only the reviewed local sources and their literal translations.
export function routines(page, name) {
  const file = new URL(
    `../../../examples/rosetta/${page}.json`,
    import.meta.url
  );
  const { source, sources } = JSON.parse(readFileSync(file, 'utf8'));
  return Object.entries({ javascript: source, ...sources }).flatMap(
    ([language, code]) => {
      const body =
        language === 'javascript'
          ? code
          : engine.translate(code, language, 'javascript');
      assert.ok(body.trim(), language);
      if (translationOnly) {
        return [];
      }
      return runInNewContext(`${body}\n${name}`, { console: { log() {} } });
    }
  );
}
