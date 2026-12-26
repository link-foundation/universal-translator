function application(link, role) {
  const [head, ...args] = link.values;
  if (link.id !== null || !head?.id || head.values.length || !args.length) {
    throw new Error(
      'Expected an anonymous question relation with a reference head'
    );
  }
  let childRole = 'operand';
  if (
    role === 'group' ||
    (role === 'section' && ['variants', 'bindings'].includes(head.id))
  ) {
    childRole = 'term';
  } else if (role === 'section' && head.id === 'definitions') {
    childRole = 'group';
  }
  return { args, childRole };
}

// Validate identities on the raw tree. A field view loses the distinction
// between an anonymous application and a definition with the same spelling.
export function validateDocument(root) {
  const identities = new Set();
  function visit(link, role) {
    const { id, values } = link;
    if (role === 'term' || role === 'root') {
      if (!id || !values.length || identities.has(id)) {
        throw new Error(`Expected a unique question definition ${id}`);
      }
      identities.add(id);
      const childRole = role === 'root' ? 'section' : 'operand';
      for (const child of values) {
        visit(child, childRole);
      }
      return;
    }
    if (role === 'operand' && id !== null && !values.length) {
      return;
    }
    const { args, childRole } = application(link, role);
    for (const child of args) {
      visit(child, childRole);
    }
  }
  visit(root, 'root');
}
