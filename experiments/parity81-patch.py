p='js/src/formal/c-pointers.js'
s=open(p).read().replace('function nativeSyntax(source, tokens) {', '''// Standard headers may accompany a self-contained pointer routine. Keep
// directives in the syntax tree and leave other preprocessing to the C reader.
const headersByLanguage = [
  ['string.h', 'cstring'],
  ['stddef.h', 'cstddef'],
  ['stdbool.h', 'stdbool.h'],
];
function headerName(spelling, cpp) {
  const name = /^#\\s*include\\s*<([^>]+)>\\s*$/u.exec(spelling)?.[1];
  return headersByLanguage.find((pair) => pair.includes(name))?.[cpp ? 1 : 0];
}

function nativeSyntax(source, tokens, cpp) {''').replace('      const pair = groups.get(spelling);','''      // Read the C++ spellings into the same nodes as their C counterparts.
      // The concrete tokens and the complete source span stay intact.
      if (cpp && token.type === 'name') {
        const at = (...values) => values.every((v, n) => bytes[i+n]?.value === v);
        let entry;
        let count = 0;
        if (spelling === 'std' && at('::')) {
          const member = bytes[i+1]?.value;
          if (member === 'size_t' || (library().has(member) && bytes[i+2]?.value === '(')) {
            entry = atom(bytes[i+1], undefined, bytes[i+2]?.value, member);
            count = 2;
          }
        } else if (spelling === 'static_cast' && at('<','std','::','size_t','>','(')) {
          entry = node('CGroup', {
            parts: [node('CSizeType', { before:'', spelling:'size_t' })],
            tail: '',
          });
          count = 5;
        } else if (spelling === 'nullptr') {
          entry = node('CNullPointer', { spelling: 'NULL' });
        }
        if (entry) {
          i += count;
          position = bytes[i-1].rawSpan[1];
          parts.push(withOrigin({...entry,before},locate(start,position)));
          continue;
        }
      }
      const pair = groups.get(spelling);''')
i=s.index("  if (syntax.id === 'cpp')");j=s.index('  if (\n    !tokens.some',i)
s=s[:i]+'''  const cpp = syntax.id === 'cpp';
  if (!cpp && syntax.id !== 'c') {
    return undefined;
  }
  const tokens = tokenize(source, { ...syntax, quotes: ['"', "'"] });
  if (cpp) {
    const ref = referenceFragment(tokens);
    if (ref) {
      return node('SourceProgram', {
        language: syntax.id,
        items: [ref],
        syntax: concreteSyntax(source, syntax.id, tokens),
      });
    }
    if (!tokens.some(t => t.type === 'symbol' && t.value === '->')) {
      return undefined;
    }
  }
  if (tokens.some(t => t.type === 'directive' && !headerName(t.value, cpp))) {
    return undefined;
  }
'''+s[j:]
s=s.replace('nativeSyntax(source, tokens);','nativeSyntax(source, tokens, cpp);')
s=s.replace("  if (entry.kind === 'CStringOperation') {","""  if (entry.kind === 'CPunctuation' && entry.spelling.startsWith('#')) {
    const name = headerName(entry.spelling, cpp);
    if (name) {
      return `#include <${name}>`;
    }
  }
  if (entry.kind === 'CStringOperation') {""")
s=s.replace("  const includes =","""  for (const part of unit.parts) {
    if (part.kind === 'CPunctuation') {
      headers.delete(headerName(part.spelling, true));
    }
  }
  const includes =""")
open(p,'w').write(s)
