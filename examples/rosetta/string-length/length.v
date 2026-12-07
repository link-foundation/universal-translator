From Stdlib Require Import ZArith String Ascii List.
Open Scope Z_scope.
Open Scope string_scope.

Definition scalars (sample : string) : Z :=
  Stdlib.ZArith.BinInt.Z.of_nat (Stdlib.Lists.List.length (Stdlib.Lists.List.filter
    (fun octet => Corelib.Init.Datatypes.orb
      (Stdlib.ZArith.BinInt.Z.ltb
        (Stdlib.ZArith.BinInt.Z.of_nat (Stdlib.Strings.Ascii.nat_of_ascii octet)) 128)
      (Stdlib.ZArith.BinInt.Z.leb 192
        (Stdlib.ZArith.BinInt.Z.of_nat (Stdlib.Strings.Ascii.nat_of_ascii octet))))
    (Stdlib.Strings.String.list_ascii_of_string sample))).

Definition bytes (sample : string) : Z :=
  Stdlib.ZArith.BinInt.Z.of_nat (Stdlib.Strings.String.length sample).

Eval vm_compute in (scalars "caféé" : Z).
Eval vm_compute in (bytes "caféé" : Z).
Eval vm_compute in (scalars "😀😃😄😁😆😅😂" : Z).
Eval vm_compute in (bytes "😀😃😄😁😆😅😂" : Z).
Eval vm_compute in (scalars "éŌķéöbcd" : Z).
Eval vm_compute in (bytes "éŌķéöbcd" : Z).
Eval vm_compute in (scalars "" : Z).
Eval vm_compute in (bytes "" : Z).
