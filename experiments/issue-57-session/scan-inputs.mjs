// Each expectation gives the exact prefix consumed after a known opener.
// Count the same prefix in UTF-16 for JS strings and in scalars for slices.
export const scanInputs = [
  ['', '/**/rest', '/*', '*/', false, false, '/**/', true],
  ['abc', '/*/* */ */!', '/*', '*/', true, false, '/*/* */ */', true],
  ['', '/*/* */ */!', '/*', '*/', false, false, '/*/* */', true],
  ['', '/*/**/', '/*', '*/', true, true, '/*/**/', false],
  ['🌿', '(* "*)" 🌏 *)!', '(*', '*)', true, true, '(* "*)" 🌏 *)', true],
  ['🌿', '(* "*)" 🌏 *)!', '(*', '*)', true, false, '(* "*)', true],
  ['', '(* "*)', '(*', '*)', false, true, '(* "*)', false],
  ['x', '🌱α🍃!', '🌱', '🍃', true, true, '🌱α🍃', true],
  ['', '<partial EN', '<', 'END', true, true, '<partial EN', false],
];
