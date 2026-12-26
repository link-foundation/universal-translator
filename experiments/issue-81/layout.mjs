import {
  createTranslator,
  formatMeta,
  reconstructConcrete,
} from '../../js/src/index.js';
const t = createTranslator();
const source =
  '// π\r\nconst x = 1;\r\nfunction plus(a) { return a + 1; }\r\nconsole.log(plus(x));\r\n';
const meta = t.toMeta(source, 'javascript');
console.log(
  meta.layout.references,
  meta.functions[0].layout,
  meta.functions[0].body.statements[0].layout,
  meta.functions[0].body.statements[0].value.layout
);
console.log(reconstructConcrete(meta.layout.syntax) === source);
const seq = t.toMeta(source, 'javascript', { representation: 'sequence' });
console.log(seq.items.map((x) => [x.field, x.value.kind, x.start]));
console.log(t.fromMeta(seq, 'python'));
console.log(formatMeta(meta, { layout: true }).slice(0, 480));
const mixed =
  'let mut map = HashMap::new();\nmod helper;\nuse crate::helper::greet;\nfn main () { let mut map=HashMap::new(); map.insert("key","value"); }';
console.log(t.toMeta(mixed, 'rust').layout.references);
