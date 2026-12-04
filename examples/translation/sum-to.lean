def sumTo (n : Nat) : Nat :=
    match n with
    | 0 => 0
    | Nat.succ k => sumTo k + n
