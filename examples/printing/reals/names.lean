-- The shortest text that reads back as the same real.
def realText2 (number : Float) : String := Id.run do
  let bits := number.toBits.toNat % 2 ^ 63
  let fraction := bits % 2 ^ 52
  let biased := bits / 2 ^ 52
  let sign := if number.toBits.toNat < 2 ^ 63 then "" else "-"
  if biased == 2047 then
    return if fraction == 0 then sign ++ "Infinity" else "NaN"
  if bits == 0 then
    return sign ++ "0"
  -- The real is mantissa * 2 ^ (shift - 1074). A text reads back as it when
  -- it lies between low and high, counted in quarters of that power of two
  -- and scaled to whole numbers with as many decimal places.
  let mantissa := if biased == 0 then fraction else fraction + 2 ^ 52
  let shift := biased - 1
  let places := 1076 - shift
  let scale := if places == 0 then 2 ^ (shift - 1076) else 5 ^ places
  let value := 4 * mantissa * scale
  let low := (4 * mantissa - (if fraction == 0 && biased > 1 then 1 else 2)) * scale
  let high := (4 * mantissa + 2) * scale
  let even := mantissa % 2 == 0
  let mut step := 1
  let mut power := 0
  while step <= high do
    step := step * 10
    power := power + 1
  -- The fewest digits first: the multiple of the step below the real and
  -- the one above it, and of two that read back the nearer one.
  let mut pick := 0
  while pick == 0 do
    step := step / 10
    power := power - 1
    let down := value / step * step
    let up := down + step
    let rest := 2 * (value - down)
    let downFits := if even then down >= low else down > low
    let upFits := if even then up <= high else up < high
    if upFits && (!downFits || rest > step || (rest == step && down / step % 2 == 1)) then
      pick := up
    else if downFits then
      pick := down
  let digits := (toString (pick / step)).toList
  let count := Int.ofNat digits.length
  let point := count + Int.ofNat power - Int.ofNat places
  let first := fun (length : Int) => String.ofList (digits.take length.toNat)
  let after := fun (length : Int) => String.ofList (digits.drop length.toNat)
  let zeros := fun (length : Int) => String.join (List.replicate length.toNat "0")
  if count <= point && point <= 21 then
    return sign ++ first count ++ zeros (point - count)
  if 0 < point && point <= 21 then
    return sign ++ first point ++ "." ++ after point
  if -6 < point && point <= 0 then
    return sign ++ "0." ++ zeros (-point) ++ first count
  let mark := if point < 1 then "e-" else "e+"
  let shown := first 1 ++ (if count > 1 then "." else "") ++ after 1
  return sign ++ shown ++ mark ++ toString (point - 1).natAbs

-- A program whose own names are the names of the routine that prints a real
-- and of what that routine works with.
partial def realText (number : Float) : Float := Id.run do
  return number / 4.0

def main : IO Unit := do
  let digits : Float := 0.1
  let text : Float := 0.2
  let huge : Float := 1.5
  let sign : Float := -1.25
  let mark : Int := 3
  IO.println (realText2 (realText 2.5 + digits + text))
  IO.println s!"{realText2 huge} and {realText2 sign} and {mark}"
