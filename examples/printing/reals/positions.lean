-- The shortest text that reads back as the same real.
def realText (number : Float) : String := Id.run do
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

-- A real in every place where a program prints one.
partial def half (value : Float) : Float := Id.run do
  return value / 2.0

def main : IO Unit := do
  let whole : Float := -40.0
  let mut ratio : Float := 98.6
  let count : Int := 3
  IO.println (realText ratio)
  IO.println (realText (half 7.5))
  IO.println s!"ratio {realText ratio} of {count}"
  IO.println s!"whole {realText whole}"
  IO.println s!"{realText ratio} {count}"
  IO.print (realText ratio)
  IO.print " and "
  IO.println (realText (half ratio))
  while ratio > 10.0 do
    ratio := half ratio
    IO.println s!"halved to {realText ratio}"
  if ratio < whole then
    IO.println (realText whole)
  else
    IO.println (realText (ratio - whole))
