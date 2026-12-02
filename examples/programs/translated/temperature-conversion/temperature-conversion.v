From Stdlib Require Import ZArith String Ascii List.
Import ListNotations.
Open Scope string_scope.
Open Scope bool_scope.
Open Scope Z_scope.
Inductive Outcome (Result State : Type) : Type :=
  | Going : State -> string -> Outcome Result State
  | Returned : Result -> string -> Outcome Result State.
Arguments Going {Result State}.
Arguments Returned {Result State}.
Definition Action (Result State : Type) := string -> Outcome Result State.
Definition pure {Result State} (state : State) : Action Result State :=
  fun output => Going state output.
Definition stop {Result State} (result : Result) : Action Result State :=
  fun output => Returned result output.
Definition bind {Result State Next} (first : Action Result State)
  (rest : State -> Action Result Next) : Action Result Next :=
  fun output => match first output with
    | Going state written => rest state written
    | Returned result written => Returned result written
    end.
Notation "x <- first ;; rest" := (bind first (fun x => rest))
  (at level 100, first at next level, right associativity).
Notation "' pattern <- first ;; rest" := (bind first (fun pattern => rest))
  (at level 100, pattern pattern, first at next level, right associativity).
Notation "first ;; rest" := (bind first (fun _ : unit => rest))
  (at level 100, right associativity).
#[bypass_check(guard)]
Fixpoint loop_while {Result State} (condition : State -> bool)
  (body : State -> Action Result State) (state : State) (output : string)
  {struct output} : Outcome Result State :=
  if condition state then
    match body state output with
    | Going next written => loop_while condition body next written
    | Returned result written => Returned result written
    end
  else Going state output.
Definition for_range {Result State} (start finish : Z)
  (body : Z -> State -> Action Result State) (state : State)
  : Action Result State :=
  bind (loop_while (fun '(index, _) => index <? finish)
    (fun '(index, current) =>
       bind (body index current) (fun next => pure (index + 1, next)))
    (start, state)) (fun '(_, final) => pure final).
Definition line_end := String (ascii_of_nat 10) EmptyString.
Definition print {Result} (text : string) : Action Result unit :=
  fun output => Going tt (output ++ text).
Definition print_line {Result} (text : string) : Action Result unit :=
  print (text ++ line_end).
#[bypass_check(guard)]
Fixpoint digits (number : Z) (written : string) {struct number} : string :=
  let digit := String (ascii_of_nat (48 + Z.to_nat (number mod 10))) EmptyString in
  if number <? 10 then digit ++ written else digits (number / 10) (digit ++ written).
Class Show (T : Type) := show : T -> string.
#[export] Instance show_integer : Show Z := fun number =>
  if number <? 0 then "-" ++ digits (- number) "" else digits number "".
#[export] Instance show_boolean : Show bool := fun truth =>
  if truth then "true" else "false".
#[export] Instance show_text : Show string := fun text => text.
Class Default (T : Type) := default : T.
#[export] Instance default_integer : Default Z := 0.
#[export] Instance default_boolean : Default bool := false.
#[export] Instance default_text : Default string := "".
#[export] Instance default_array : Default (list Z) := [].
Definition value {Result} (body : Action Result Result) : Result :=
  match body "" with Going result _ => result | Returned result _ => result end.
Definition call {Result} (procedure : Action unit unit) : Action Result unit :=
  fun output => match procedure output with
    | Going _ written => Going tt written
    | Returned _ written => Going tt written
    end.
Definition run (main : Action unit unit) : string :=
  match main "" with Going _ written => written | Returned _ written => written end.
Definition item (array : list Z) (index : Z) : Z := List.nth (Z.to_nat index) array 0.
Fixpoint with_item_at (array : list Z) (index : nat) (value : Z) : list Z :=
  match array, index with
  | nil, _ => nil
  | cons _ rest, O => cons value rest
  | cons first rest, S next => cons first (with_item_at rest next value)
  end.
Definition with_item array index value := with_item_at array (Z.to_nat index) value.
Definition filled (length : Z) (value : Z) : list Z := List.repeat value (Z.to_nat length).
Definition size (array : list Z) : Z := Z.of_nat (List.length array).
Set Warnings "-non-recursive".

From Stdlib Require Import Floats.
Open Scope Z_scope.

Definition real_of_integer (number : Z) : float :=
  match Z.abs number with
  | Zpos magnitude => SF2Prim (binary_round prec emax (number <? 0) magnitude 0)
  | _ => PrimFloat.zero
  end.

Definition ut_struct_zero : nat := O.

Definition real_gt (left right : float) := PrimFloat.ltb right left.
Definition real_ge (left right : float) := PrimFloat.leb right left.

(* Positive floats measured in units of 2^-1075, including subnormals. *)
Definition real_scale := 2 ^ 1075.
Definition real_scaled (number : float) : Z :=
  match Prim2SF number with
  | S754_finite _ mantissa exponent => Z.shiftl (Zpos mantissa) (exponent + 1075)
  | _ => 0
  end.

Definition real_remainder (left right : float) : float :=
  if PrimFloat.is_nan left || PrimFloat.is_nan right ||
     PrimFloat.is_infinity left || PrimFloat.is_zero right
  then PrimFloat.nan
  else if PrimFloat.is_infinity right then left
  else
    let sign := PrimFloat.get_sign left in
    match real_scaled left mod real_scaled right with
    | Zpos magnitude => SF2Prim (binary_round prec emax sign magnitude (-1075))
    | _ => if sign then PrimFloat.neg_zero else PrimFloat.zero
    end.

Definition real_ratio (exponent : Z) : Z * Z :=
  if exponent <? 0 then (1, 10 ^ (- exponent)) else (10 ^ exponent, 1).

Definition real_magnitude (number : Z) : Z :=
  let estimate := (Z.log2 number - 1075) * 30103 / 100000 in
  let '(numerator, denominator) := real_ratio estimate in
  if number * denominator <? real_scale * numerator then estimate - 1
  else
    let '(numerator, denominator) := real_ratio (estimate + 1) in
    if number * denominator <? real_scale * numerator then estimate else estimate + 1.

Definition real_nearest (numerator denominator : Z) : Z :=
  let '(whole, rest) := Z.div_eucl numerator denominator in
  if (((denominator <? 2 * rest)%Z) ||
    ((denominator =? 2 * rest)%Z && Z.odd whole))%bool
  then whole + 1 else whole.

(* The interval halfway to each adjacent float rounds back to the input.
   The interval includes its endpoints for an even significand. *)
Fixpoint real_shortest (remaining : nat) (number low high : Z)
  (inclusive : bool) (exponent : Z) : Z * Z :=
  let '(numerator, denominator) := real_ratio exponent in
  let factor := real_scale * numerator in
  let mantissa := real_nearest (number * denominator) factor in
  let inside := fun candidate =>
    let scaled := 2 * candidate * factor in
    let lower := low * denominator in
    let upper := high * denominator in
    if inclusive then ((lower <=? scaled)%Z && (scaled <=? upper)%Z)%bool
    else ((lower <? scaled)%Z && (scaled <? upper)%Z)%bool in
  if inside mantissa then (mantissa, exponent)
  else if inside (mantissa - 1) then (mantissa - 1, exponent)
  else if inside (mantissa + 1) then (mantissa + 1, exponent)
  else match remaining with
    | O => (mantissa, exponent)
    | S next => real_shortest next number low high inclusive (exponent - 1)
    end.

Fixpoint real_zeros (count : nat) : string :=
  match count with O => "" | S previous => "0" ++ real_zeros previous end.

Fixpoint real_trim (fuel : nat) (mantissa exponent : Z) : Z * Z :=
  match fuel with
  | O => (mantissa, exponent)
  | S remaining =>
      if mantissa mod 10 =? 0 then real_trim remaining (mantissa / 10) (exponent + 1)
      else (mantissa, exponent)
  end.

Definition real_format (mantissa exponent : Z) : string :=
  let '(mantissa, exponent) := real_trim 17 mantissa exponent in
  let text := digits mantissa "" in
  let size := Z.of_nat (String.length text) in
  let point := size + exponent in
  let prefix := fun count => substring 0 (Z.to_nat count) text in
  let suffix := fun start => substring (Z.to_nat start) (Z.to_nat (size - start)) text in
  if ((-5 <=? point)%Z && (point <=? 21)%Z)%bool then
    if point <=? 0 then "0." ++ real_zeros (Z.to_nat (-point)) ++ text
    else if size <=? point then text ++ real_zeros (Z.to_nat (point - size))
    else prefix point ++ "." ++ suffix point
  else
    (if size =? 1 then text else prefix 1 ++ "." ++ suffix 1) ++
    (if point <=? 0 then "e-" ++ digits (1 - point) ""
     else "e+" ++ digits (point - 1) "").

Definition real_render (input : float) : string :=
  match Prim2SF input with
  | S754_nan => "NaN"
  | S754_zero sign => if sign then "-0" else "0"
  | S754_infinity sign => if sign then "-Infinity" else "Infinity"
  | S754_finite sign mantissa _ =>
      let positive := PrimFloat.abs input in
      let previous := real_scaled (PrimFloat.next_down positive) in
      let next := PrimFloat.next_up positive in
      let number := real_scaled positive in
      let after := if PrimFloat.is_infinity next
        then 2 * number - previous else real_scaled next in
      let '(coefficient, exponent) := real_shortest 16 number (previous + number)
        (number + after) (Z.even (Zpos mantissa)) (real_magnitude number) in
      (if sign then "-" else "") ++ real_format coefficient exponent
  end.

#[export] Instance show_real : Show float := real_render.
#[export] Instance default_real : Default float := PrimFloat.zero.
#[export] Instance default_real_array : Default (list float) := [].
Definition real_item (array : list float) (index : Z) : float :=
  List.nth (Z.to_nat index) array PrimFloat.zero.
Fixpoint real_with_item_at (array : list float) (index : nat) (item : float) : list float :=
  match array, index with
  | [], _ => []
  | _ :: tail, O => item :: tail
  | head :: tail, S rest => head :: real_with_item_at tail rest item
  end.
Definition real_with_item array (index : Z) item :=
  real_with_item_at array (Z.to_nat index) item.
Definition real_filled (length : Z) (item : float) : list float :=
  List.repeat item (Z.to_nat length).
Definition real_size (array : list float) : Z := Z.of_nat (List.length array).

(* Convert temperatures between Celsius and Fahrenheit *)
Definition to_fahrenheit (celsius : float) : float := value (
  stop (PrimFloat.add (PrimFloat.div (PrimFloat.mul celsius (9.0%float)) (5.0%float)) (32.0%float))).

Definition to_celsius (fahrenheit : float) : float := value (
  stop (PrimFloat.div (PrimFloat.mul (PrimFloat.sub fahrenheit (32.0%float)) (5.0%float)) (9.0%float))).

Definition main : Action unit unit := (
  print_line (show (to_fahrenheit (37.5%float))) ;;
  print_line (show (to_fahrenheit (PrimFloat.opp (17.5%float)))) ;;
  print_line (show (to_celsius (99.5%float))) ;;
  print_line (show (to_celsius (0.5%float))) ;;
  pure tt).

Eval vm_compute in run main.
