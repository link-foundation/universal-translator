import { available } from '../../examples/programs/verify-native.mjs';
import { naturalLanguageIds } from '../../js/src/natural/catalog.js';

const controlled = new Set(naturalLanguageIds());

// Only for focused native probes. The full verifier requires every edition.
// Controlled profiles run via JavaScript and swift-1.mjs always checks the
// edition's ontology independently of the historical compiler.
export function nativeProbeTargets(task, installed = available) {
  return Object.keys(task.sources).filter(
    (id) => !controlled.has(id) && (id !== 'swift@1' || installed('swiftc-1'))
  );
}
