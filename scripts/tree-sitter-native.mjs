import {
  importTreeSitterNative,
  renderTreeSitterNative as render,
} from '../vendor/meta-language-grammar/src/grammar-importers/tree-sitter-native.js';
import { nestGrammarLinks } from '../js/src/grammar/links.js';

export { importTreeSitterNative };

export function renderTreeSitterNative(native, options) {
  return nestGrammarLinks(render(native, options));
}
