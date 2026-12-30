import CommonLibrary

partial def ut_obj_new436f756e746572 (value : Int) : IO Int := do
  let ut_obj_self : Int := (← CommonLibrary.mapCreate ())
  CommonLibrary.mapSet ut_obj_self "tag" 0
  CommonLibrary.mapSet ut_obj_self ".value" value
  return ut_obj_self

partial def ut_obj_body0v696e637265617365 (ut_obj_self : Int) (amount : Int) : IO Int := do
  CommonLibrary.mapSet ut_obj_self ".value" ((← CommonLibrary.mapGet ut_obj_self ".value") + amount)
  return 0

partial def ut_obj_body0r72656164 (ut_obj_self : Int) : IO Int := do
  return (← CommonLibrary.mapGet ut_obj_self ".value")

partial def ut_obj_call696e637265617365 (ut_obj_self : Int) (ut_obj_arg1 : Int) : IO Int := do
  if (← CommonLibrary.mapGet ut_obj_self "tag") == 0 then
    return (← ut_obj_body0v696e637265617365 ut_obj_self ut_obj_arg1)
  return (← CommonLibrary.mapGet ut_obj_self "missing method")

partial def ut_obj_call72656164 (ut_obj_self : Int) : IO Int := do
  if (← CommonLibrary.mapGet ut_obj_self "tag") == 0 then
    return (← ut_obj_body0r72656164 ut_obj_self)
  return (← CommonLibrary.mapGet ut_obj_self "missing method")

def main : IO Unit := do
  let first : Int := (← ut_obj_new436f756e746572 3)
  let second : Int := (← ut_obj_new436f756e746572 7)
  let _ := (← ut_obj_call696e637265617365 first 2)
  IO.println (← ut_obj_call72656164 first)
  IO.println (← ut_obj_call72656164 second)
