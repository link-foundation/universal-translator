(* Host bindings for programs that use stdin, files or command-line arguments.
   Their Action interface remains available in Rocq. The external functions
   are supplied when the program is extracted to OCaml for execution. *)
From Stdlib Require Import ExtrOcamlBasic ExtrOcamlNativeString
  ExtrOCamlInt63 ExtrOCamlFloats.

Module HostIO.

Parameter input_line : unit -> string.
Parameter input_file : string -> string.
Parameter input_file_lines : string -> list string.
Parameter output_file : string -> string -> unit.
Parameter argv : bool -> list string.

Definition read_line {Result} (_ : unit) : Action Result string :=
  fun output => Going (input_line tt) output.
Definition read_file {Result} (path : string) : Action Result string :=
  fun output => Going (input_file path) output.
Definition read_file_lines {Result} (path : string) : Action Result (list string) :=
  fun output => Going (input_file_lines path) output.
Definition process_arguments {Result} (include_program : bool) : Action Result (list string) :=
  fun output => Going (argv include_program) output.
Definition write_file {Result} (path contents : string) : Action Result unit :=
  fun output => match output_file path contents with tt => Going tt output end.

Definition result {Result Value} (action : Action Value Value) : Action Result Value :=
  fun output => match action output with
  | Going value written | Returned value written => Going value written
  end.

Definition and_values {Result} (left right : Action Result bool) : Action Result bool :=
  bind left (fun flag => if flag then right else pure false).
Definition or_values {Result} (left right : Action Result bool) : Action Result bool :=
  bind left (fun flag => if flag then pure true else right).

#[bypass_check(guard)]
Fixpoint loop_while_io {Result State} (condition : State -> Action Result bool)
  (body : State -> Action Result State) (state : State) (output : string)
  {struct output} : Outcome Result State :=
  bind (condition state) (fun flag =>
    if flag then bind (body state) (loop_while_io condition body) else pure state) output.

Fixpoint for_each_text {Result State} (items : list string)
  (body : string -> State -> Action Result State) (state : State)
  : Action Result State :=
  match items with
  | [] => pure state
  | first :: rest => bind (body first state) (for_each_text rest body)
  end.

#[export] Instance default_text_array : Default (list string) := [].

Definition text_item (array : list string) (index : Z) : string :=
  List.nth (Z.to_nat index) array EmptyString.
Definition text_size (array : list string) : Z := Z.of_nat (List.length array).

Extract Constant input_line => "Rocq_host_io.read_line".
Extract Constant input_file => "Rocq_host_io.read_file".
Extract Constant input_file_lines => "Rocq_host_io.read_file_lines".
Extract Constant output_file => "Rocq_host_io.write_file".
Extract Constant argv => "Rocq_host_io.process_arguments".

End HostIO.

(* Emit stdout in action order, including prompts before a blocking read. *)
Extract Constant print => "(fun text output -> print_string text; flush stdout; Going ((), output))".
Unset Extraction Optimize.
Set Warnings "-extraction-default-directory".
