// A Go hex float has a binary exponent. Round at the final exponent,
// including subnormals, to avoid two rounds through an imprecise integer.
import { SyntaxError } from '../../translation/source-syntax.js';

function binary64(whole, fraction, exponent) {
  // Fifteen significant hex digits include at least 57 bits, enough
  // for the mantissa and rounding bit. Only a sticky bit is needed below.
  const digits = (whole + fraction).replace(/^0+/, '');
  const prefix = digits.slice(0, 15);
  const bits = [...prefix]
    .map((digit) => parseInt(digit, 16).toString(2).padStart(4, '0'))
    .join('')
    .replace(/^0+/, '');
  const leading =
    exponent +
    bits.length -
    1 +
    4 * (digits.length - prefix.length - fraction.length);
  if (!bits || leading < -1075) {
    return 0;
  }
  const width = Math.min(53, leading + 1075);
  const top = bits.slice(0, width).padEnd(width, '0');
  let mantissa = top ? parseInt(top, 2) : 0;
  if (
    bits[width] === '1' &&
    (mantissa % 2 ||
      bits.includes('1', width + 1) ||
      /[^0]/.test(digits.slice(15)))
  ) {
    mantissa++;
  }
  return mantissa * 2 ** (leading + 1 - width);
}

export function goHexReal(source, line) {
  const match =
    /^0[xX]([\da-fA-F_]*)(?:\.([\da-fA-F_]*))?(?:[pP]([+-]?[\d_]*))?/.exec(
      source
    );
  if (!match || (match[2] === undefined && match[3] === undefined)) {
    return undefined;
  }
  const [spelling, whole, fraction = '', exponent] = match;
  const validDigits = (digits) =>
    !digits.endsWith('_') && !digits.includes('__');
  if (
    !(whole || fraction) ||
    !validDigits(whole) ||
    !validDigits(fraction) ||
    fraction.startsWith('_') ||
    !exponent ||
    !/^[+-]?\d(?:_?\d)*$/.test(exponent)
  ) {
    throw new SyntaxError('Invalid Go hexadecimal real', line);
  }
  const value = binary64(
    whole.replaceAll('_', ''),
    fraction.replaceAll('_', ''),
    Number(exponent.replaceAll('_', ''))
  );
  if (!Number.isFinite(value)) {
    throw new SyntaxError('Go hexadecimal real overflows binary64', line);
  }
  return { length: spelling.length, decimal: value.toExponential() };
}
