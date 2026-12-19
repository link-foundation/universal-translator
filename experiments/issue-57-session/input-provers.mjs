// Independent algorithms for the two theorem provers. The Rocq prelude
// is the same Action library used by the existing Loops/While fixture.
import loops from '../../examples/rosetta/1172.json' with { type: 'json' };
import operations from '../../data/runtime/runtime-operations.json' with { type: 'json' };

function scalars(id) {
  return [
    ['TextLength', 'ut_scalar_length'],
    ['TextItem', 'ut_scalar_at'],
  ]
    .map(([kind, name]) => {
      const title = `Universal Translator Unicode scalar operation: ${name}`;
      const comment = id === 'lean' ? `-- ${title}` : `(* ${title} *)`;
      return `${comment}\n${operations[id][kind].replaceAll('@NAME@', name)}`;
    })
    .join('\n\n');
}

const leanNumber = (
  key
) => `  let row${key} : String := (← CommonLibrary.readLine ())
  let mut ${key} : Int := 0
  let mut place${key} : Int := 1
  let mut pos${key} : Int := (ut_scalar_length row${key})
  while pos${key} > 0 do
    pos${key} := pos${key} - 1
    let token${key} : String := (ut_scalar_at row${key} pos${key})
    for digit in (0 : Int)...<10 do
      if token${key} == (ut_scalar_at "0123456789" digit) then
        ${key} := ${key} + digit * place${key}
        place${key} := place${key} * 10
  if (ut_scalar_at row${key} 0) == "-" then
    ${key} := 0 - ${key}`;

const leanCompare = `${leanNumber('alpha')}
${leanNumber('beta')}
  if alpha == beta then
    IO.println "equal"
  if alpha > beta then
    IO.println "greater"
  if alpha < beta then
    IO.println "less"`;

const leanPalindrome = `  let phrase : String := (← CommonLibrary.readLine ())
  let mut low : Int := 0
  let mut high : Int := (ut_scalar_length phrase) - 1
  let mut mismatches : Int := 0
  while low < high do
    if (ut_scalar_at phrase low) != (ut_scalar_at phrase high) then
      mismatches := mismatches + 1
    low := low + 1
    high := high - 1
  if mismatches > 0 then
    IO.println "no"
  if mismatches == 0 then
    IO.println "yes"`;

function rocqNumber(key, input) {
  const scale = `place${key}`,
    pos = `pos${key}`;
  const pair = `(${key}, ${scale})`,
    triple = `(${key}, ${scale}, ${pos})`;
  return `  ut_io_value_${input} <- HostIO.read_line tt ;;
  let row${key} : string := ut_io_value_${input} in
  let ${key} : Z := 0 in
  let ${scale} : Z := 1 in
  let ${pos} : Z := (ut_scalar_length row${key}) in
  '${triple} <- loop_while (fun '${triple} => ${pos} >? 0) (fun '${triple} =>
    let ${pos} := ${pos} - 1 in
    let token${key} : string := (ut_scalar_at row${key} ${pos}) in
    '${pair} <- for_range 0 10 (fun digit '${pair} =>
      '${pair} <- (if String.eqb token${key} (ut_scalar_at "0123456789" digit) then
        let ${key} := ${key} + digit * ${scale} in
        let ${scale} := ${scale} * 10 in
        pure ${pair}
      else pure ${pair}) ;;
      pure ${pair}) ${pair} ;;
    pure ${triple}) ${triple} ;;
  ${key} <- (if String.eqb (ut_scalar_at row${key} 0) "-" then
    let ${key} := 0 - ${key} in
    pure ${key}
  else pure ${key}) ;;`;
}

const rocqCompare = `${rocqNumber('alpha', 1)}
${rocqNumber('beta', 2)}
  (if alpha =? beta then print_line "equal" ;; pure tt else pure tt) ;;
  (if alpha >? beta then print_line "greater" ;; pure tt else pure tt) ;;
  (if alpha <? beta then print_line "less" ;; pure tt else pure tt) ;;`;

const rocqPalindrome = `  ut_io_value_1 <- HostIO.read_line tt ;;
  let phrase : string := ut_io_value_1 in
  let low : Z := 0 in
  let high : Z := (ut_scalar_length phrase) - 1 in
  let mismatches : Z := 0 in
  '(low, high, mismatches) <- loop_while (fun '(low, high, mismatches) => low <? high)
    (fun '(low, high, mismatches) =>
      mismatches <- (if negb (String.eqb (ut_scalar_at phrase low) (ut_scalar_at phrase high)) then
        let mismatches := mismatches + 1 in
        pure mismatches
      else pure mismatches) ;;
      let low := low + 1 in
      let high := high - 1 in
      pure (low, high, mismatches)) (low, high, mismatches) ;;
  (if mismatches >? 0 then print_line "no" ;; pure tt else pure tt) ;;
  (if mismatches =? 0 then print_line "yes" ;; pure tt else pure tt) ;;`;

const rocqPrelude = loops.sources.rocq.split('Definition main : Action')[0];

export function inputProvers(pageid) {
  const copies = pageid === 16;
  const lean = copies
    ? '  CommonLibrary.writeFileBytes "output.txt" (← CommonLibrary.readFileBytes "input.txt")'
    : pageid === 469
      ? leanCompare
      : leanPalindrome;
  const rocq = copies
    ? `  ut_io_value_1 <- HostIO.read_file_bytes "input.txt" ;;
  HostIO.write_file_bytes "output.txt" ut_io_value_1 ;;`
    : pageid === 469
      ? rocqCompare
      : rocqPalindrome;
  const definitions = (id) => (copies ? '' : `${scalars(id)}\n\n`);
  return {
    lean: `import CommonLibrary

${definitions('lean')}def main : IO Unit := do
${lean}
`,
    rocq: `${rocqPrelude}Load common_library_io.

${definitions('rocq')}Definition main (_ : unit) : Action unit unit := (
${rocq}
  pure tt).

Extraction "extracted.ml" main.
`,
  };
}
