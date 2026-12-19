import { sourcePaths } from '../issue-32/module-paths.mjs';
import { bindingLinks, linkModules } from './module-bindings.mjs';

const root = new URL('../../', import.meta.url);
const entries = sourcePaths(root, /\.m?js$/u, 'js/src');
const modules = linkModules(entries);
const stats = {
  entries: entries.length,
  modules: modules.size,
  imports: 0,
  exports: 0,
  forwarded: 0,
  ambiguous: 0,
  assets: 0,
  host: 0,
};
for (const [path, record] of modules) {
  stats.imports += record.imports.size;
  stats.exports += record.exports.size;
  stats.ambiguous += record.ambiguous.length;
  for (const binding of record.exports.values()) {
    if (binding.path !== path) {
      stats.forwarded++;
    }
  }
  for (const { concept } of record.requests) {
    if (concept === 'module-asset-import') {
      stats.assets++;
    }
    if (concept === 'module-host-import') {
      stats.host++;
    }
  }
}
console.log(bindingLinks(modules));
console.error(JSON.stringify(stats));
