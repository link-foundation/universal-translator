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

mutual
-- A real printed by a function alone, beside functions that call each other.
partial def isEven (count : Int) : Bool := Id.run do
  if count == 0 then
    return true
  return isOdd (count - 1)

partial def isOdd (count : Int) : Bool := Id.run do
  if count == 0 then
    return false
  return isEven (count - 1)

partial def show_ (value : Float) : IO Unit := do
  IO.println s!"shown {realText (value / 4.0)}"
end

def main : IO Unit := do
  show_ 98.6
  show_ (-40.0)
  if isEven 10 then
    show_ 0.5
