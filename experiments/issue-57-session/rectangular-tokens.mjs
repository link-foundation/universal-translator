import { tokenize } from '../../js/src/formal/lexer.js';
import { languageSyntax } from '../../js/src/formal/languages.js';

for (const [id, source] of Object.entries({
  javascript:
    'const cells = Array.from({ length: rows }, () => new Array(cols).fill(0));\ncells[r][c] = 9;',
  python: 'cells = [[0] * cols for _ in range(rows)]\ncells[r][c] = 9',
  rust: 'let mut cells = vec![vec![0; cols as usize]; rows as usize];\ncells[r as usize][c as usize] = 9;',
  go: 'cells := make([][]int, rows)\nfor i := 0; i < rows; i++ {\n cells[i] = make([]int, cols)\n}\ncells[r][c] = 9',
})) {
  const tokens = tokenize(source, languageSyntax(id));
  console.log(
    id,
    tokens.map(({ type, value }) => [type, value])
  );
}
