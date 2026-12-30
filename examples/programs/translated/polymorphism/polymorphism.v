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

Load common_library_io.

Load common_library.

#[bypass_check(guard)]
Fixpoint ut_obj_new537175617265 (side : Z) {struct side} : Action (Z) (Z) := (
  ut_io_value_1 <- HostIO.map_create tt ;;
  let ut_obj_self : Z := ut_io_value_1 in
  ut_io_value_2 <- HostIO.map_set ut_obj_self "tag" 0 ;;
  let _ := ut_io_value_2 in
  ut_io_value_3 <- HostIO.map_set ut_obj_self ".side" side ;;
  let _ := ut_io_value_3 in
  stop ut_obj_self).

#[bypass_check(guard)]
Fixpoint ut_obj_body0r61726561 (ut_obj_self : Z) {struct ut_obj_self} : Action (Z) (Z) := (
  ut_io_value_4 <- HostIO.map_get ut_obj_self ".side" ;;
  ut_io_value_5 <- HostIO.map_get ut_obj_self ".side" ;;
  stop (ut_io_value_4 * ut_io_value_5)).

#[bypass_check(guard)]
Fixpoint ut_obj_new52656374616e676c65 (width : Z) (height : Z) {struct width} : Action (Z) (Z) := (
  ut_io_value_6 <- HostIO.map_create tt ;;
  let ut_obj_self : Z := ut_io_value_6 in
  ut_io_value_7 <- HostIO.map_set ut_obj_self "tag" 1 ;;
  let _ := ut_io_value_7 in
  ut_io_value_8 <- HostIO.map_set ut_obj_self ".width" width ;;
  let _ := ut_io_value_8 in
  ut_io_value_9 <- HostIO.map_set ut_obj_self ".height" height ;;
  let _ := ut_io_value_9 in
  stop ut_obj_self).

#[bypass_check(guard)]
Fixpoint ut_obj_body1r61726561 (ut_obj_self : Z) {struct ut_obj_self} : Action (Z) (Z) := (
  ut_io_value_10 <- HostIO.map_get ut_obj_self ".width" ;;
  ut_io_value_11 <- HostIO.map_get ut_obj_self ".height" ;;
  stop (ut_io_value_10 * ut_io_value_11)).

#[bypass_check(guard)]
Fixpoint ut_obj_call61726561 (ut_obj_self : Z) {struct ut_obj_self} : Action (Z) (Z) := (
  ut_io_value_12 <- HostIO.map_get ut_obj_self "tag" ;;
  (if ut_io_value_12 =? 0 then
    ut_io_value_13 <- HostIO.result (ut_obj_body0r61726561 ut_obj_self) ;;
    stop ut_io_value_13
  else
    pure tt) ;;
  ut_io_value_14 <- HostIO.map_get ut_obj_self "tag" ;;
  (if ut_io_value_14 =? 1 then
    ut_io_value_15 <- HostIO.result (ut_obj_body1r61726561 ut_obj_self) ;;
    stop ut_io_value_15
  else
    pure tt) ;;
  ut_io_value_16 <- HostIO.map_get ut_obj_self "missing method" ;;
  stop ut_io_value_16).

#[bypass_check(guard)]
Fixpoint show_area (shape : Z) {struct shape} : Action unit unit := (
  ut_io_value_17 <- HostIO.result (ut_obj_call61726561 shape) ;;
  print_line (show ut_io_value_17) ;;
  pure tt).

Definition main (_ : unit) : Action unit unit := (
  ut_io_value_18 <- HostIO.result (ut_obj_new537175617265 4) ;;
  ut_io_value_19 <- HostIO.result (show_area ut_io_value_18) ;;
  let _ := ut_io_value_19 in
  ut_io_value_20 <- HostIO.result (ut_obj_new52656374616e676c65 4 5) ;;
  ut_io_value_21 <- HostIO.result (show_area ut_io_value_20) ;;
  let _ := ut_io_value_21 in
  pure tt).

Extraction "extracted.ml" main.
