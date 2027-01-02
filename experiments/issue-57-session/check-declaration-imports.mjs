// Compile related API surfaces together. The external parser is a type
// obligation only. No generated function implementation is assumed.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { readSource } from './module-bindings.mjs';
import { translateDeclarations } from './declaration-exports.mjs';

function declarations(path) {
  const source = readSource(path);
  const rust = translateDeclarations(source, 'typescript', path);
  assert.ok(rust, `Cannot lower ${path} to Rust`);
  const returned = translateDeclarations(rust.output, 'rust', path);
  assert.ok(returned, `Cannot recover ${path} from Rust`);
  assert.equal(returned.meta, rust.meta);
  assert.equal(returned.output, source);
  return rust.output;
}

const input = `pub mod formal {
 pub mod languages { ${declarations('js/src/formal/languages.d.ts')} }
}
pub mod grammar {
 pub mod tree_sitter_data { ${declarations('js/src/grammar/tree-sitter-data.d.ts')} }
 pub mod tree_sitter_coverage { ${declarations('js/src/grammar/tree-sitter-coverage.d.ts')} }
 pub mod tree_sitter_syntax { ${declarations('js/src/grammar/tree-sitter-syntax.d.ts')} }
}
pub mod translation {
 pub mod concrete_syntax { ${declarations('js/src/translation/concrete-syntax.d.ts')} }
}
pub mod questions {
 pub mod lookup { ${declarations('js/src/questions/lookup.d.ts')} }
}
use questions::lookup::{QuestionApi, QuestionOptions};
use grammar::tree_sitter_data::TreeSitterGrammarData;
use grammar::tree_sitter_coverage::{TreeSitterMapping,TreeSitterMappingValue::*};
use grammar::tree_sitter_syntax::{Functions, Shape1};
pub fn syntax<F: Functions>(grammar: TreeSitterGrammarData, parser: F::Parser) -> Box<dyn Shape1> {
 F::create_tree_sitter_syntax(grammar,parser,None)
}
pub fn transcribe(codec:&dyn Shape1,source:String)->String {
 codec.write(codec.read(source))
}
fn main(){
let options = QuestionOptions {
    from: None, api: Some(QuestionApi::Web), path: Some("user.name".into()),
};
assert_eq!(options.api.unwrap().as_str(), "web");
assert_eq!(options.path.as_deref(), Some("user.name"));
let leaf = translation::concrete_syntax::ConcreteLeaf {
    kind: translation::concrete_syntax::Tags1::Token, r#type: "word".into(),
    start: 0.0, end: 3.0, text: "abc".into(),
};
assert_eq!(leaf.kind.as_str(), "Token");
let node = TreeSitterGrammarData {
    name: "test".into(), rules: Default::default(), externals: None,
    extra_properties: Default::default(),
};
assert!(node.externals.is_none());
 let mut mapping=TreeSitterMapping::new();
 mapping.set("z".into(), Concept { concept: "add".into() });
 mapping.set("a".into(), Surface { surface: "+".into() });
 mapping.set("z".into(), Both { concept:"sum".into(),surface:"+".into() });
 assert!(matches!(mapping.get("z"),Some(Both {concept,surface}) if concept=="sum" && surface=="+"));
 assert_eq!(mapping.entries().iter().map(|(key,_)|key.as_str()).collect::<Vec<_>>(),["z","a"]);
 assert!(matches!(mapping.remove("a"),Some(Surface {surface}) if surface=="+"));
 mapping.set("b".into(), SyntaxRole { syntax_role:"delimiter".into() });
 assert!(matches!(mapping.get("b"),Some(SyntaxRole {syntax_role}) if syntax_role=="delimiter"));
}
`;
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const temp = mkdtempSync(join(tmpdir(), 'check-declarations-'));
  try {
    const binary = join(temp, 'check');
    execFileSync(
      'rustc',
      [
        '--edition=2021',
        '-Dwarnings',
        '-Cpanic=abort',
        '-Ccodegen-units=1',
        '-',
        '-o',
        binary,
      ],
      { input, timeout: 30000 }
    );
    execFileSync(binary, [], { timeout: 30000 });
    console.log(
      'Verified six declaration modules, method and parser types, named string unions and ordered union maps'
    );
  } finally {
    rmSync(temp, { recursive: true, force: true });
  }
}
