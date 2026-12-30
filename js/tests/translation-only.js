import { itUnless, sandboxed } from './helpers/skip.js';

// Deno needs env permission to consult the CI mode.
export const translationOnly =
  !sandboxed && globalThis.process?.env.UT_TRANSLATION_ONLY === '1';
export const itNative = itUnless(translationOnly && 'translation-only checks');
