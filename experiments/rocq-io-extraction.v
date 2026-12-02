(* Run in a temporary directory with `rocq compile rocq_io_extraction.v`
   and `ocamlc extracted.mli extracted.ml -o extracted`. The extracted
   program writes a prompt before taking two lines from stdin in order. *)
From Stdlib Require Import ExtrOcamlBasic ExtrOcamlNativeString.
From Stdlib Require Import String.
Open Scope string_scope.

Parameter host_read_line : unit -> string.
Parameter host_print_line : string -> unit.

Definition IO (A : Type) := unit -> A.
Definition bind {A B} (action : IO A) (next : A -> IO B) : IO B :=
  fun _ => let result := action tt in next result tt.
Definition print_line (text : string) : IO unit := fun _ => host_print_line text.

Definition main : IO unit :=
  bind (print_line "prompt") (fun _ =>
  bind host_read_line (fun first =>
  bind host_read_line (fun second =>
  print_line (first ++ " | " ++ second)))).

Extract Constant host_read_line => "(fun () -> try read_line () with End_of_file -> """")".
Extract Constant host_print_line => "print_endline".
Definition run := main tt.
Extraction "extracted.ml" run.
