// Reproduce the migration of legacy strings to executable link expressions.
// Operates only on files still declaring legacy templates or grammar macros.
import { readdir, readFile, writeFile } from 'node:fs/promises';
import { Link } from 'links-notation';
import { parseLinks } from '../js/src/meta/links.js';

const atom = (value) => Link.escapeReference(value);
const expression = (kind, ...values) => `(${kind}: ${values.join(' ')})`;

function definition(text) {
  const pieces = [];
  let offset = 0;
  const markers =
    /\{([a-zA-Z][a-zA-Z0-9-]*)\}|@([a-z][a-z0-9-]*)(?:\[([^\]]+)\])?/gu;
  for (const match of text.matchAll(markers)) {
    if (match.index > offset) {
      pieces.push(expression('literal', atom(text.slice(offset, match.index))));
    }
    if (match[1]) {
      pieces.push(expression('capture', match[1]));
    } else {
      const bindings = (match[3]?.split(',') ?? []).map((binding) => {
        const [from, to] = binding.split('=');
        return expression(from, to);
      });
      pieces.push(expression('reference', match[2], ...bindings));
    }
    offset = match.index + match[0].length;
  }
  if (offset < text.length) {
    pieces.push(expression('literal', atom(text.slice(offset))));
  }
  return pieces.length === 1 ? pieces[0] : expression('sequence', ...pieces);
}

function entries(field, indent) {
  return field.values.map(({ id, values }) => {
    const variants = values.map(({ id }) => definition(id));
    const value =
      variants.length === 1 ? variants[0] : expression('choice', ...variants);
    return `${indent}${id}: ${value}`;
  });
}

for (const file of await readdir(
  new URL('../data/natural/', import.meta.url)
)) {
  if (!file.endsWith('.lino')) {
    continue;
  }
  const path = new URL(`../data/natural/${file}`, import.meta.url);
  const source = await readFile(path, 'utf8');
  const [document] = parseLinks(source);
  if (document?.id !== 'natural') {
    continue;
  }
  let output = source;
  for (const field of document.values) {
    if (field.id === 'note' && !field.values[0].values.length) {
      output = output.replace(
        /^ {2}note:.*$/mu,
        `  note: ${definition(field.values[0].id)}`
      );
      continue;
    }
    if (!['templates', 'grammar'].includes(field.id)) {
      continue;
    }
    const start = output.indexOf(`  ${field.id}:\n`);
    if (start < 0) {
      throw new Error(`Missing section ${file}/${field.id}`);
    }
    const rest = output.slice(start + 3).search(/^ {2}\S/gmu);
    const end = rest < 0 ? output.length : start + 3 + rest;
    const lines = ['  definitions:'];
    if (field.id === 'templates') {
      lines.push('    productions:', ...entries(field, '      '));
    } else {
      for (const section of field.values) {
        lines.push(`    ${section.id}:`, ...entries(section, '      '));
      }
    }
    output = `${output.slice(0, start) + lines.join('\n')}\n${output.slice(end)}`;
  }
  if (output !== source) {
    await writeFile(path, output);
  }
}
