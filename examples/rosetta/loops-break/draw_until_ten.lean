-- Universal Translator bounded random operation: ut_random_below2
private partial def ut_random_below2 (limit : Int) : IO Int := do
  if limit < 1 || limit > 2147483647 then
    throw (IO.userError "invalid bounded random draw")
  let bound := limit.toNat
  if let some progress ← IO.getEnv "UT_NATIVE_RANDOM_PROGRESS" then
    let path := System.FilePath.mk progress
    let expected := (← IO.getEnv "UT_NATIVE_RANDOM_BOUND").bind String.toNat?
    if expected != some bound then
      IO.FS.withFile path .append (fun file => file.putStr "B")
      throw (IO.userError "random draw bound differs from fixture")
    let tape := ((← IO.getEnv "UT_NATIVE_RANDOM_VALUES").getD "").splitOn ","
    let position := (← IO.FS.readBinFile path).size
    let some draw := tape[position]?.bind String.toNat?
      | do
          IO.FS.withFile path .append (fun file => file.putStr "E")
          throw (IO.userError "random draw after fixture exhaustion")
    IO.FS.withFile path .append (fun file => file.putStr "+")
    return Int.ofNat draw
  let size : Nat := 18446744073709551616
  let cutoff := size - size % bound
  let draw := (ByteArray.toUInt64LE! (← IO.getRandomBytes 8)).toNat
  if draw < cutoff then
    return Int.ofNat (draw % bound)
  ut_random_below2 limit

def main : IO Unit := do
  while true do
    let chosen : Int := (← ut_random_below2 20)
    IO.println chosen
    if chosen == 10 then
      break
    let other : Int := (← ut_random_below2 20)
    IO.println other
