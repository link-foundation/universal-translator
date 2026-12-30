import CommonLibrary

partial def ut_obj_new537175617265 (side : Int) : IO Int := do
  let ut_obj_self : Int := (← CommonLibrary.mapCreate ())
  CommonLibrary.mapSet ut_obj_self "tag" 0
  CommonLibrary.mapSet ut_obj_self ".side" side
  return ut_obj_self

partial def ut_obj_body0r61726561 (ut_obj_self : Int) : IO Int := do
  return (← CommonLibrary.mapGet ut_obj_self ".side") * (← CommonLibrary.mapGet ut_obj_self ".side")

partial def ut_obj_new52656374616e676c65 (width : Int) (height : Int) : IO Int := do
  let ut_obj_self : Int := (← CommonLibrary.mapCreate ())
  CommonLibrary.mapSet ut_obj_self "tag" 1
  CommonLibrary.mapSet ut_obj_self ".width" width
  CommonLibrary.mapSet ut_obj_self ".height" height
  return ut_obj_self

partial def ut_obj_body1r61726561 (ut_obj_self : Int) : IO Int := do
  return (← CommonLibrary.mapGet ut_obj_self ".width") * (← CommonLibrary.mapGet ut_obj_self ".height")

partial def ut_obj_call61726561 (ut_obj_self : Int) : IO Int := do
  if (← CommonLibrary.mapGet ut_obj_self "tag") == 0 then
    return (← ut_obj_body0r61726561 ut_obj_self)
  if (← CommonLibrary.mapGet ut_obj_self "tag") == 1 then
    return (← ut_obj_body1r61726561 ut_obj_self)
  return (← CommonLibrary.mapGet ut_obj_self "missing method")

partial def showArea (shape : Int) : IO Unit := do
  IO.println (← ut_obj_call61726561 shape)

def main : IO Unit := do
  showArea (← ut_obj_new537175617265 4)
  showArea (← ut_obj_new52656374616e676c65 4 5)
