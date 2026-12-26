// The local artwork and its sources are listed in public/brands/NOTICE.txt.
// Natural languages have no official logos. Use a wordmark, never a flag.
const colors = {
  ada: '596776',
  agda: '101010',
  arm64: '0091BD',
  bash: '293138',
  blood: 'dc1f3a',
  c: '3949ab',
  cpp: '004482',
  csharp: '68217a',
  cil: '512bd4',
  crystal: '111111',
  d: 'B03931',
  dart: '00A8E1',
  elixir: '8847B9',
  fortran: '734f96',
  gas: '0000bf',
  gml: '121212',
  go: '00acd7',
  groovy: '619cbc',
  java: 'EA2D2E',
  javascript: 'f0db4f',
  julia: '389826',
  jvm: 'EA2D2E',
  kotlin: '7f52ff',
  kova: 'E8452C',
  lean: '315a94',
  llvm: '5A90B6',
  lua: '000080',
  matlab: 'd35400',
  nasm: '113b6a',
  nim: 'ffe953',
  objc: '0b5a9d',
  pascal: '0288d1',
  perl: '212177',
  php: '777bb3',
  python: '3776ab',
  r: '1f65b7',
  rattle: 'e5a00d',
  rocq: '260085',
  ruby: 'd91404',
  rust: 'b7410e',
  scala: 'de3423',
  sql: 'ffda44',
  swift: 'F05138',
  typescript: '007acc',
  vb: '004e8c',
  wat: '654ff0',
  zig: 'f7a41d',
};

export function brandFor({ id, group }) {
  if (group === 'natural') {
    // Stable hues keep the same language recognisable across visits.
    const hue = [...id].reduce(
      (hash, c) => (hash * 31 + c.codePointAt(0)) % 360,
      0
    );
    return { color: `hsl(${hue} 60% 40%)`, mark: id.slice(0, 2).toUpperCase() };
  }
  const file = id === 'jvm' ? 'java' : id;
  return {
    color: `#${colors[id]}`,
    image: `brands/${file}.${id === 'lean' ? 'png' : 'svg'}`,
  };
}

export const targetPath = (id) => `to/${id}/`;

export function targetPage(entries, pathname) {
  const match = /\/to\/([a-z0-9-]+)(?:\/index\.html|\/)?$/u.exec(pathname);
  const entry = entries.find((item) => item.id === match?.[1]);
  if (!entry) {
    return undefined;
  }
  return {
    ...entry,
    ...brandFor(entry),
    root: pathname.slice(0, match.index + 1),
  };
}

export const sampleOutput = '42';
export const targetSample = `console.log(${sampleOutput});\n`;
