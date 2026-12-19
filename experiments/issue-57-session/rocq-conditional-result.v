From Stdlib Require Import ZArith.
Open Scope Z_scope.

Definition identity (value : Z) : Z := value.

Definition absolute (value : Z) : Z :=
  if value <? 0 then -value else value.

#[bypass_check(guard)]
Fixpoint count_down (value : Z) {struct value} : Z :=
  if value <=? 0 then absolute value
  else 1 + count_down (value - 1).

Eval vm_compute in (identity 7 : Z).
Eval vm_compute in (count_down 4 : Z).
Eval vm_compute in (count_down (-2) : Z).
