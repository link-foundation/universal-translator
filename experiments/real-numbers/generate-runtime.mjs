import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const source = fileURLToPath(new URL('print-real.c', import.meta.url));
const compile = (...options) =>
  execFileSync(
    process.env.CLANG || 'clang-18',
    [
      '-Os',
      '-fPIC',
      '-fno-unwind-tables',
      '-fno-asynchronous-unwind-tables',
      '-S',
      ...options,
      source,
      '-o',
      '-',
    ],
    { encoding: 'utf8' }
  );

// Prefix compiler-local symbols so they cannot collide with program labels.
const assembly = (...options) =>
  compile(...options)
    .split('\n')
    .map((line) => line.replace(/\s*(?:# |\/\/).*$/u, '').trimEnd())
    .filter(
      (line) =>
        line &&
        !/^\s*\.(?:file|ident|addrsig|globl)\b/u.test(line) &&
        !line.includes('.note.GNU-stack')
    )
    .map((line) => line.replaceAll('.L', '.Lut_real_'));

const intel = assembly('-masm=intel');
const nasm = intel.flatMap((line) => {
  const clean = line.trim();
  if (
    /^\.(?:intel_syntax|type|size)\b/u.test(clean) ||
    clean.startsWith('.Lut_real_func_end')
  ) {
    return [];
  }
  if (clean.startsWith('.asciz')) {
    return [`    db ${clean.slice(7)}, 0`];
  }
  if (clean.startsWith('.quad')) {
    return [`    dq ${clean.slice(6)}`];
  }
  if (clean.startsWith('.p2align')) {
    return [`    align ${2 ** Number.parseInt(clean.slice(9), 10)}`];
  }
  if (clean.startsWith('.section')) {
    return ['section .rodata'];
  }
  if (clean === '.text') {
    return ['section .text'];
  }
  return [
    line
      .replaceAll('.Lut_real_', 'ut_real_')
      .replaceAll('rip + ', '')
      .replaceAll(' ptr ', ' ')
      .replaceAll('xmmword ', 'oword ')
      .replace('movabs', 'mov')
      .replace(/(\bror\s+\w+)$/u, '$1, 1')
      .replace('stdout@GOTPCREL', 'stdout wrt ..got')
      .replace('@PLT', ' wrt ..plt'),
  ];
});

const llvm = compile('-emit-llvm')
  .split('\n')
  .filter(
    (line) =>
      /^(?:@|define|declare|\s|[\d}])/u.test(line) &&
      !line.includes('@llvm.lifetime.')
  )
  .map((line) =>
    line
      .replace(/\s*;.*$/u, '')
      .replace(/, ![\w.]+ !\d+/gu, '')
      .replace(/ #\d+/gu, '')
      .replace(/(getelementptr(?: inbounds)?) (?:nuw|nusw) /gu, '$1 ')
      .replace(/icmp samesign /gu, 'icmp ')
      .replace(/ captures\(none\)/gu, '')
      .replaceAll('@.str', '@ut_real_str')
      .replace(/^define (.* @ut_)/u, 'define private $1')
  );

const text = (lines) => lines.join('\n').trimEnd();
const runtime = {
  nasm: text([
    'extern stdout',
    'extern fputs',
    'extern snprintf',
    'extern strtod',
    'extern memcpy',
    'extern memset',
    ...nasm,
  ]),
  gas: text(assembly()),
  arm64: text(assembly('--target=aarch64-linux-gnu')),
  llvm: text(llvm),
};
const readSource = (file) =>
  readFileSync(new URL(file, import.meta.url), 'utf8').trimEnd();
const writeRuntime = (file, value) =>
  writeFileSync(
    new URL(`../../data/runtime/${file}.json`, import.meta.url),
    `${JSON.stringify(value, null, 2)}\n`
  );
writeRuntime('native-real-printing', runtime);
writeRuntime('managed-real-printing', {
  jvm: readSource('print-real.j'),
  cil: readSource('print-real.il'),
});
writeRuntime('rocq-reals', readSource('rocq-prelude.v'));
writeRuntime('wasm-remainder', readSource('remainder.wat'));
