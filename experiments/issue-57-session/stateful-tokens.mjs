import { tokenize } from '../../js/src/formal/lexer.js';
import { languageSyntax } from '../../js/src/formal/languages.js';

for (const [id, source] of Object.entries({
  javascript:
    'function build(period) {\n  let memory = seed(period);\n  return (value) => {\n    memory = step(memory, value);\n    return memory[0];\n  };\n}\nconst stream = build(3);\nconst next = stream(2.5);',
  python:
    'def build(period):\n    memory = seed(period)\n    def feed(value):\n        nonlocal memory\n        memory = step(memory, value)\n        return memory[0]\n    return feed\nstream = build(3)\nnext = stream(2.5)',
  go: 'func build(period int) func(float64) float64 {\n    memory := seed(period)\n    return func(value float64) float64 {\n        memory = step(memory, value)\n        return memory[0]\n    }\n}\nstream := build(3)\nnext := stream(2.5)',
  rust: 'fn build(period: i64) -> impl FnMut(f64) -> f64 {\n    let mut memory = seed(period);\n    return move |value: f64| -> f64 {\n        memory = step(memory.clone(), value);\n        return memory[0];\n    };\n}\nlet mut stream = build(3);\nlet next = stream(2.5);',
})) {
  const tokens = tokenize(source, languageSyntax(id));
  console.log(
    id,
    tokens
      .map(({ type, value }) =>
        ['name', 'symbol', 'number'].includes(type)
          ? value
          : `${type}[${String(value).trim()}]`
      )
      .join(' ')
  );
}
