import { loadSavedStandards } from './saved-standards.js';
import { translatePair } from '../../../js/src/live/translate-pair.js';

globalThis.onmessage = ({ data }) => {
  if ('standards' in data) {
    loadSavedStandards({ getItem: () => data.standards });
    return;
  }
  globalThis.postMessage({ id: data.id, result: translatePair(data.request) });
};
