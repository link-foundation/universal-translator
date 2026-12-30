// Compare the original exported function with Rust generated from its
// meaning. Include unknown evidence, rounded ties and validation order.
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { rankInterpretations } from '../../js/src/translation/referents.js';
import { readSource } from './module-bindings.mjs';
import { translateRankingModule } from './ranking-exports.mjs';

const { output } = translateRankingModule(
  readSource('js/src/translation/referents.js'),
  'javascript'
);
const count = (count, total = 10) => ({ count, total });
const candidate = (id, change = {}) => ({
  id,
  type: ['kind', 'item'],
  back: ['word'],
  confidence: null,
  sourceEvidence: count(9),
  targetEvidence: count(8),
  context: 0.75,
  ...change,
});
const a = candidate('a');
const b = candidate('b');
const cases = [
  [[], undefined],
  [
    [
      b,
      a,
      candidate('d', { type: ['other'] }),
      candidate('c', { context: 1, back: [] }),
    ],
    ['kind'],
  ],
  [[a], ['kind', 'item', 'narrow']],
  [
    [
      candidate('x', { sourceEvidence: null }),
      candidate('z', { context: null }),
      candidate('y', { targetEvidence: null, context: null }),
    ],
    [],
  ],
  [
    [
      candidate('half', { context: 0.0000005 }),
      candidate('third', { sourceEvidence: count(1, 3) }),
      candidate('zero', { context: -0 }),
      candidate('tiny', { targetEvidence: count(1, 4294967295) }),
    ],
  ],
  [[candidate('exact', { context: 0 }), candidate('higher', { back: [] })]],
  [[candidate('a', { context: -0 }), candidate('A', { context: 0 })]],
  [
    [candidate('filtered', { sourceEvidence: count(-1), type: ['other'] }), a],
    ['kind'],
  ],
  [[candidate('upper', { context: NaN })], ['other']],
  [[candidate('dup'), candidate('dup')], ['other']],
  [[candidate('bad id')]],
  [[candidate('')]],
  [[candidate('other', { type: [] })]],
  [[candidate('none', { sourceEvidence: count(0, 0), context: Infinity })]],
  ...[-0.1, 1.1, NaN].map((context) => [[candidate('outside', { context })]]),
  ...[
    count(5, 4),
    count(-1),
    count(1.25),
    count(0, 0),
    count(0, 4294967296),
    count(1, Infinity),
  ].map((sourceEvidence) => [[candidate('count', { sourceEvidence })]]),
];
const bits = (value) => {
  const data = new DataView(new ArrayBuffer(8));
  data.setFloat64(0, value);
  return data.getBigUint64(0).toString(16).padStart(16, '0');
};
function expected([candidates, prefix]) {
  let result;
  try {
    result = rankInterpretations('word', candidates, prefix);
  } catch (error) {
    return error.message;
  }
  const rows = result.candidates.map((row, i) => {
    const original = candidates.find((v) => v.id === row.id);
    assert.notEqual(row, original);
    assert.equal(row.back, original.back);
    assert.equal(original.confidence, null);
    const preferred = result.preferred[i] === row;
    return [row.id, row.roundTrip, preferred, ...row.confidence.map(bits)].join(
      '|'
    );
  });
  return rows.join(',');
}
const json = JSON.stringify;
const number = (n) =>
  Number.isNaN(n)
    ? 'f64::NAN'
    : n === Infinity
      ? 'f64::INFINITY'
      : Object.is(n, -0)
        ? '-0.0'
        : Number.isInteger(n)
          ? `${n}.0`
          : String(n);
const observation = (v) =>
  v ? `Some((${number(v.count)},${number(v.total)}))` : 'None';
function row({ id, type, back, context, sourceEvidence, targetEvidence }) {
  const value = context === null ? 'None' : `Some(${number(context)})`;
  return `(${json(id)}, &${json(type)}, ${Boolean(back.length)}, ${value}, ${observation(sourceEvidence)}, ${observation(targetEvidence)})`;
}
const fixtures = cases.map(
  ([rows, prefix]) =>
    `(&[${rows.map(row).join(',')}], ${prefix ? `Some(&${json(prefix)})` : 'None'})`
);
const input = `pub mod ranking {
${output}}
use ranking::*;
use std::{cell::RefCell,rc::Rc};
type Observation=Option<(f64,f64)>;
type Row=(&'static str,&'static [&'static str],bool,Option<f64>,Observation,Observation);
fn observation(pair: Observation)->Value{
    let Some((a,b))=pair else {return Value::Null};
    Value::Record(Rc::new(RefCell::new(vec![("count".into(),Value::Number(a)),("total".into(),Value::Number(b))])))
}
fn texts(words:&[&str])->Value{
    Value::List(Rc::new(RefCell::new(words.iter().map(|word|Value::Text((*word).into())).collect())))
}
fn candidate(&(id,path,matched,context,a,b):&Row)->Record{
    vec![
        ("id".into(),Value::Text(id.into())),
        ("type".into(),texts(path)),
        ("back".into(),texts(if matched {&["word"]} else {&[]})),
        ("confidence".into(),Value::Null),
        ("sourceEvidence".into(),observation(a)),
        ("targetEvidence".into(),observation(b)),
        ("context".into(),context.map(Value::Number).unwrap_or(Value::Null)),
    ]
}
fn main(){
    let cases:&[(&[Row],Option<&[&str]>)]=&[${fixtures.join(',\n')}];
    for &(rows,prefix) in cases {
        let data:Vec<_>=rows.iter().map(candidate).collect();
        let result=match rank_interpretations("word",&data,prefix){
            Ok(result)=>result,
            Err(error)=>{println!("{}",error);continue;}
        };
        for (i,item) in result.candidates.iter().enumerate(){
            let row=item.borrow();
            let Value::Text(id)=&row[0].1 else {panic!()};
            let Value::List(back)=&row[2].1 else {panic!()};
            let Value::List(bounds)=&row[3].1 else {panic!()};
            let Value::Boolean(matched)=&row[7].1 else {panic!()};
            let original=&data[rows.iter().position(|v|v.0==id).unwrap()];
            assert!(matches!(&original[2].1,Value::List(list) if Rc::ptr_eq(back,list)));
            assert!(matches!(&original[3].1,Value::Null));
            let preferred=i<result.preferred.len();
            assert!(!preferred || Rc::ptr_eq(item,&result.preferred[i]));
            if i!=0 {print!(",");}
            print!("{}|{}|{}",id,matched,preferred);
            for bound in bounds.borrow().iter(){
                let Value::Number(n)=bound else {panic!()};
                print!("|{:016x}",n.to_bits());
            }
        }
        println!();
    }
}
`;
if (process.env.UT_TRANSLATION_ONLY !== '1') {
  const directory = mkdtempSync(join(tmpdir(), 'ranking-exports-'));
  try {
    const binary = join(directory, 'probe');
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
    const result = execFileSync(binary, [], {
      encoding: 'utf8',
      timeout: 30000,
    });
    assert.equal(result, `${cases.map(expected).join('\n')}\n`);
    console.log(
      `Matched ${cases.length} ranking, validation, alias and confidence cases against JavaScript.`
    );
  } finally {
    rmSync(directory, { recursive: true, force: true });
  }
}
