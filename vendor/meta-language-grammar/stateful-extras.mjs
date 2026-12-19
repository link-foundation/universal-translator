// Backport link-foundation/meta-language@98b6ce0a533773a1d04e209daada318167a19946.
// The pinned executor lacks rawStart and the split prefix on external trivia.
// Match whole lines so an upstream change requires an explicit patch review.
const replacements = [
  [2255, "  // allowed in the current mode. Returns the new offset and the trivia leaves.", "  // allowed in the current mode. State follows the selected parse, with a\n  // snapshot at each leaf boundary for tokens that retake an extra's text."],
  [2263, "    if (trivia.length === 0) return { end: position, leaves: NO_CHILDREN };", "    if (trivia.length === 0) return { end: position, leaves: NO_CHILDREN, state, states: [state] };"],
  [2272, "    const mode = state.modes[state.modes.length - 1];", "    let current = state;"],
  [2273, "    const leaves = [];", "    const leaves = [];\n    const states = [state];"],
  [2277, "      leaves.push({ type: 'token', kind: null, start: 0, end: 3, trivia: true });", "      leaves.push({ type: 'token', kind: null, start: 0, end: 3, trivia: true });\n      states.push(current);"],
  [2285, "      let bestKind = null;", "      let bestKind = null;\n      let bestResult = null;\n      const mode = current.modes[current.modes.length - 1];"],
  [2291, "        const end = this.quietly(() => longestResult(this.evaluate(item.expression, cursor, state, true))?.end ?? -1);", "        const result = this.quietly(() => longestResult(this.evaluate(item.expression, cursor, current, true)));\n        const end = result?.end ?? -1;"],
  [2294, "          bestKind = item.kind;", "          bestKind = item.kind;\n          bestResult = result;"],
  [2298, "      const extra = this.extraNode(bestKind, cursor, best, state);", "      const extra = this.extraNode(bestKind, cursor, best, current);"],
  [2301, "      cursor = extra?.end ?? best;", "      cursor = extra?.end ?? best;\n      while (states.length <= leaves.length) states.push(current);\n      current = extra?.state ?? bestResult.state;\n      states[leaves.length] = current;"],
  [2306, "    const skipped = { end: cursor, leaves };", "    const skipped = { end: cursor, leaves, state: current, states };"],
  [2344, "      return node ? { node: { ...node, trivia: true }, end: best.end } : null;", "      return node ? { node: { ...node, trivia: true }, end: best.end, state: best.state } : null;"],
  [2381, "    return inToken ? { end: position, leaves: NO_CHILDREN } : this.skipTrivia(position, state);", "    return inToken ? { end: position, leaves: NO_CHILDREN, state, states: [state] } : this.skipTrivia(position, state);"],
  [2389, "    const starts = [{ end: position, leaves: NO_CHILDREN }];", "    const starts = [{ end: position, leaves: NO_CHILDREN, state, states: [state] }];"],
  [2391, "    const { leaves } = this.skipTrivia(position, state);", "    const { leaves, states } = this.skipTrivia(position, state);"],
  [2393, "      if (leaf.kind !== null) starts.push({ end: leaf.end, leaves: leaves.slice(0, index + 1) });", "      if (leaf.kind !== null) starts.push({ end: leaf.end, leaves: leaves.slice(0, index + 1), state: states[index + 1], states: states.slice(0, index + 2) });"],
  [2449, "  tokenBeforeExtra(item, start, leaves, state) {", "  tokenBeforeExtra(item, start, leaves, states) {"],
  [2451, "    const at = leaves.findIndex((leaf) => {", "    const at = leaves.findIndex((leaf, index) => {"],
  [2455, "      const reach = this.quietly(() => longestResult(this.evaluate(item, leaf.start, state, true))?.end ?? -1);", "      const reach = this.quietly(() => longestResult(this.evaluate(item, leaf.start, states[index], true))?.end ?? -1);"],
  [2460, "    if (at >= 0 && isSeparator(leaves[at]) && this.quietly(() => longestResult(this.evaluate(item, leaves[at].start, state, true))?.end ?? -1) > start) {", "    if (at >= 0 && isSeparator(leaves[at]) && this.quietly(() => longestResult(this.evaluate(item, leaves[at].start, states[at], true))?.end ?? -1) > start) {"],
  [2472, "      for (const leaf of leaves.slice(0, at < 0 ? leaves.length : at)) {", "      for (const [index, leaf] of leaves.slice(0, at < 0 ? leaves.length : at).entries()) {"],
  [2474, "        const reach = this.prefixReach(item, leaf.start, state);", "        const reach = this.prefixReach(item, leaf.start, states[index]);"],
  [2478, "    return at < 0 ? { end: start, leaves } : { end: leaves[at].start, leaves: leaves.slice(0, at) };", "    return at < 0 ? { end: start, leaves, state: states[leaves.length], states } : { end: leaves[at].start, leaves: leaves.slice(0, at), state: states[at], states: states.slice(0, at + 1) };"],
  [2487, "    if (!reaches.has(position)) reaches.set(position, this.prefixReachOf(expression, position, state));\n    return reaches.get(position);", "    const key = `${position}|${state.key}`;\n    if (!reaches.has(key)) reaches.set(key, this.prefixReachOf(expression, position, state));\n    return reaches.get(key);"],
  [2625, "    let { end: start, leaves } = this.terminalStart(position, state, inToken);", "    let { end: start, leaves, states } = this.terminalStart(position, state, inToken);"],
  [2627, "    if (this.lexing && leaves.length > 0) ({ start, end, leaves } = this.beforeSeparator(expression, start, leaves));", "    if (this.lexing && leaves.length > 0) ({ start, end, leaves } = this.beforeSeparator(expression, start, leaves));\n    state = states[leaves.length];"],
  [2706, "          starts = [this.tokenBeforeExtra(expression.item, starts[0].end, starts[0].leaves, state)];", "          starts = [this.tokenBeforeExtra(expression.item, starts[0].end, starts[0].leaves, starts[0].states)];"],
  [2727, "          for (const { end, leaves } of starts) {\n            for (const result of this.tokenLeaf(expression.item, end, leaves, state, inToken, null)) {", "          for (const { end, leaves, state: afterTrivia } of starts) {\n            for (const result of this.tokenLeaf(expression.item, end, leaves, afterTrivia, inToken, null)) {"],
  [2741, "        return this.elementFailed(start, leaves, state, missingOf(expression.item), expression, scanned ? null : (cursor) => this.evaluate(expression, cursor, state, false));", "        return this.elementFailed(start, leaves, starts[0].state, missingOf(expression.item), expression, scanned ? null : (cursor) => this.evaluate(expression, cursor, starts[0].state, false));"],
  [3312, "    const { end: start, leaves } = this.terminalStart(position, state, inToken);", "    const { end: start, leaves, state: afterTrivia } = this.terminalStart(position, state, inToken);\n    state = afterTrivia;"],
  [3365, "    const { end: start, leaves } = this.terminalStart(position, state, inToken);", "    const { end: start, leaves, state: afterTrivia } = this.terminalStart(position, state, inToken);\n    state = afterTrivia;"],
  [3391, "    const { end: start, leaves } = this.terminalStart(position, state, inToken);", "    const { end: start, leaves, state: afterTrivia } = this.terminalStart(position, state, inToken);\n    state = afterTrivia;"],
  [3556, "      let { end: start, leaves } = this.terminalStart(position, state, inToken);", "      let { end: start, leaves, states } = this.terminalStart(position, state, inToken);"],
  [3567, "        else if (rule.kind === 'token') ({ end: start, leaves } = this.tokenBeforeExtra(rule.expression, start, leaves, state));", "        else if (rule.kind === 'token') ({ end: start, leaves, states } = this.tokenBeforeExtra(rule.expression, start, leaves, states));"],
  [3568, "      }", "      }\n      state = states[leaves.length];"],
  [3689, "    const { end: start, leaves } = this.terminalStart(position, state, inToken);", "    const { end: start, leaves, state: afterTrivia } = this.terminalStart(position, state, inToken);\n    state = afterTrivia;"],
];

export function statefulExtras(bytes) {
  const lines = bytes.toString('utf8').split('\n');
  for (const [line, before, after] of replacements.slice().reverse()) {
    const count = before.split('\n').length;
    if (lines.slice(line - 1, line - 1 + count).join('\n') !== before) {
      throw new Error('Review the scanner state patch against upstream');
    }
    lines.splice(line - 1, count, after);
  }
  return Buffer.from(lines.join('\n'));
}
