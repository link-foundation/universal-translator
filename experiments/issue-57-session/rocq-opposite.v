From Stdlib Require Import ZArith.
Open Scope Z_scope.
Definition opposite (n : Z) := - n.
Example check_opposite : opposite 2 = -2 := eq_refl.
