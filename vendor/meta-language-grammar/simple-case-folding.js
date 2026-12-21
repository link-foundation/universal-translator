// Unicode 16 simple folding (C + S, without full or Turkic mappings).
// Matches regex-syntax 0.8.12's data version; see data/UNICODE-LICENSE.txt.
import table from '../../data/unicode-simple-folding.json' with { type: 'json' };

const groups = table.groups.map((group) => [...group]);
const equivalents = new Map(groups.flatMap((group) => group.map((c) => [c, group])));
const character = (value) => ({ kind: 'char', value });

function membership(item) {
  if (item.kind === 'char') return (value) => value === item.value;
  if (item.kind === 'range') {
    const start = item.start.codePointAt(0);
    const end = item.end.codePointAt(0);
    return (value) => value.codePointAt(0) >= start && value.codePointAt(0) <= end;
  }
  // Use the same property membership as the native JavaScript executor.
  // Folding does not change the importer's existing property approximations.
  const property = item.kind === 'script' ? `Script=${item.value}` : item.value;
  const pattern = new RegExp(`^\\p{${property}}$`, 'u');
  return (value) => pattern.test(value);
}

function foldClass(node) {
  const predicates = node.items.map(membership);
  const contains = (c) => predicates.some((test) => test(c));
  const added = new Set();
  for (const group of groups) {
    if (!group.some(contains)) continue;
    for (const c of group) if (!contains(c)) added.add(c);
  }
  // Close the excluded set before complementing a negated class.
  return { ...node, items: [...node.items, ...[...added].map(character)] };
}

export function foldTreeSitterPattern(node) {
  switch (node.kind) {
    case 'char': {
      const group = equivalents.get(node.value);
      return group ? { kind: 'class', negated: false, items: group.map(character) } : node;
    }
    case 'class': return foldClass(node);
    case 'seq': case 'alt':
      return { ...node, items: node.items.map(foldTreeSitterPattern) };
    case 'repeat': case 'and': case 'not':
      // Set intersection/difference fold both operands before the operation,
      // as regex-syntax does in visit_class_set_binary_op_post.
      return { ...node, item: foldTreeSitterPattern(node.item) };
    default: return node;
  }
}
