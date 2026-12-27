import { selectTargets } from '../../examples/programs/native-programs.mjs';
import { versionsOf } from '../../js/src/formal/versions.js';

// Every explicit edition must go through translation. Only an alias for
// the default edition can use the unversioned native runner.
export function regexTargets(group) {
  const members = new Set(selectTargets({ group }));
  return selectTargets().flatMap((base) => {
    const editions = versionsOf(base).map((version) => {
      const target = `${base}@${version.version}`;
      return { target, runner: version.default ? base : target };
    });
    return [{ target: base, runner: base }, ...editions].filter(({ target }) =>
      // The legacy toolchain job installs the Scala 2.9 compiler and JVM.
      group && target === 'scala@2.9' ? group === 'other' : members.has(base)
    );
  });
}
