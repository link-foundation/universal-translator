// Independent source fixtures. The language libraries provide the real
// printer and the Rocq action type. No translator output supplies a body.
import halves from '../../examples/rosetta/1172.json' with { type: 'json' };
import rocqReals from '../../data/runtime/rocq-reals.json' with { type: 'json' };
import printing from '../../data/runtime/real-printing.json' with { type: 'json' };

function rocqArray(vector) {
  if (!vector) {
    return 'real_filled 0 (0.0%float)';
  }
  const numbers = vector
    .split(', ')
    .map((x) =>
      x.startsWith('-')
        ? `(PrimFloat.opp (${x.slice(1)}%float))`
        : `(${x}%float)`
    );
  return `[${numbers.join('; ')}]`;
}

export function vectorPrograms(vectors, names) {
  const cases = (declare, output) =>
    [...vectors.map((v, i) => declare(names[i], v)), ...names.map(output)].join(
      '\n'
    );

  const gml = `${printing.gml.replaceAll('$TEXT$', 'ut_real_text').trimEnd()}

function square_total(points) {
    var subtotal = 0.0;
    var remaining = array_length(points);
    while (remaining > 0) {
        remaining -= 1;
        var coordinate = points[remaining];
        subtotal = coordinate * coordinate + subtotal;
    }
    return subtotal;
}

${cases(
  (n, v) => `var ${n} = ${v ? `[${v}]` : 'array_create(0, 0.0)'};`,
  (n) => `show_debug_message(ut_real_text(square_total(${n})));`
)}
`;

  const lean = `${printing.lean.replaceAll('$TEXT$', 'realText').trimEnd()}

partial def squareTotal (points : Array Float) : Float := Id.run do
  let mut subtotal : Float := 0.0
  let mut remaining : Int := Int.ofNat points.size
  while remaining > 0 do
    remaining := remaining - 1
    let coordinate : Float := points[Int.toNat remaining]!
    subtotal := coordinate * coordinate + subtotal
  return subtotal

def main : IO Unit := do
${cases(
  (n, v) =>
    `  let ${n} : Array Float := ${v ? `#[${v}]` : 'Array.replicate 0 0.0'}`,
  (n) => `  IO.println (realText (squareTotal ${n}))`
)}
`;

  const rocq = `${halves.sources.rocq.split('Definition main')[0]}${rocqReals.trimEnd()}

#[bypass_check(guard)]
Fixpoint square_total (points : list float) {struct points} : float := value (
  let subtotal : float := (0.0%float) in
  subtotal <- for_range 0 (real_size points) (fun offset subtotal =>
    let position : Z := real_size points - offset - 1 in
    let coordinate : float := real_item points position in
    let subtotal := PrimFloat.add (PrimFloat.mul coordinate coordinate) subtotal in
    pure subtotal) subtotal ;;
  stop subtotal).

Definition main : Action unit unit := (
${cases(
  (n, v) => `  let ${n} : list float := ${rocqArray(v)} in`,
  (n) => `  print_line (show (square_total ${n})) ;;`
)}
  pure tt).

Eval vm_compute in run main.
`;

  const bash = `LC_ALL=C awk '{
    total = 0.0
    for (i = NF; i >= 1; --i) total += $i * $i
    printf "%.17g\\n", total
}' <<'UT_VECTORS'
${vectors.map((v) => v.replaceAll(', ', ' ')).join('\n')}
UT_VECTORS
`;

  const sql = `WITH RECURSIVE ut_vectors(ut_key, ut_data) AS (
  VALUES
${vectors
  .map((v, i) => `    (${i}, '[${v.replaceAll(', ', ',')}]')`)
  .reverse()
  .join(',\n')}
), ut_fold(ut_key, ut_data, ut_step, ut_total) AS (
  SELECT ut_key, ut_data, 0, 0.0 FROM ut_vectors
  UNION ALL
  SELECT ut_key, ut_data, ut_step + 1, json_extract(ut_data, printf('$[%d]', ut_step)) * json_extract(ut_data, printf('$[%d]', ut_step)) + ut_total
  FROM ut_fold WHERE ut_step < json_array_length(ut_data)
)
SELECT printf('%!.17g', ut_total) FROM ut_fold
WHERE ut_step = json_array_length(ut_data) ORDER BY ut_key;
`;
  return { gml, lean, rocq, bash, sql };
}
