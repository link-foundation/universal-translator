(* Host bindings for programs that use stdin, stderr, files, arguments or random draws.
   Their Action interface remains available in Rocq. The external functions
   are supplied when the program is extracted to OCaml for execution. *)
From Stdlib Require Import ExtrOcamlBasic ExtrOcamlNativeString
  ExtrOCamlInt63 ExtrOCamlFloats.
From Stdlib Require Uint63.

Parameter Worker : Type -> Type.
Parameter Descriptor : Type.
Inductive Socket := socket : Descriptor -> Socket.
Definition descriptor (s : Socket) := match s with socket fd => fd end.
Inductive Handle := handle : Worker Z -> Handle.
Definition worker (h : Handle) := match h with handle t => t end.
Definition UtThreadHandle := Handle.
Definition UtTcpListener := Socket.
Definition UtTcpStream := Socket.
Extract Constant Worker "'a" => "'a Rocq_host_io.worker".
Extract Constant Descriptor => "Unix.file_descr".

Module HostIO.

(* PrimFloat has no general binary64 exponentiation primitive. *)
Parameter real_power : PrimFloat.float -> PrimFloat.float -> PrimFloat.float.
Extract Constant real_power =>
  "(fun x y -> Float64.of_float (Float64.to_float x ** Float64.to_float y))".

Parameter spawn : (unit -> Z) -> Worker Z.
Parameter join : Worker Z -> Z.
Parameter listen : string -> PrimInt63.int -> Descriptor.
Parameter port : Descriptor -> PrimInt63.int.
Parameter connect : string -> PrimInt63.int -> Descriptor.
Parameter accept : Descriptor -> Descriptor.
Parameter send : Descriptor -> string -> unit.
Parameter receive : Descriptor -> PrimInt63.int -> string.
Parameter close : Descriptor -> unit.

Extract Constant spawn => "Rocq_host_io.thread_start".
Extract Constant join => "Rocq_host_io.thread_join".
Extract Constant listen => "Rocq_host_io.tcp_listen".
Extract Constant port => "Rocq_host_io.tcp_port".
Extract Constant connect => "Rocq_host_io.tcp_connect".
Extract Constant accept => "(fun s -> fst (Unix.accept s))".
Extract Constant send => "Rocq_host_io.tcp_send".
Extract Constant receive => "Rocq_host_io.tcp_receive".
Extract Constant close => "Unix.close".

Definition count63 (n : Z) :=
  Uint63.of_Z (if ((0 <=? n) && (n <=? 2147483647))%Z then n else 2147483648).
Definition thread_start {R} (f : unit -> Z) : Action R UtThreadHandle :=
  fun out => Going (handle (spawn f)) out.
Definition thread_join {R} (h : UtThreadHandle) : Action R Z :=
  fun out => Going (join (worker h)) out.
Definition tcp_listen {R} (host : string) (p : Z) : Action R Socket :=
  fun out => Going (socket (listen host (count63 p))) out.
Definition tcp_connect {R} (host : string) (p : Z) : Action R Socket :=
  fun out => Going (socket (connect host (count63 p))) out.
Definition tcp_local_port {R} (s : Socket) : Action R Z :=
  fun out => Going (Uint63.to_Z (port (descriptor s))) out.
Definition tcp_accept {R} (s : Socket) : Action R Socket :=
  fun out => Going (socket (accept (descriptor s))) out.
Definition tcp_send {R} (s : Socket) (text : string) : Action R unit :=
  fun out => match send (descriptor s) text with tt => Going tt out end.
Definition tcp_receive {R} (s : Socket) (n : Z) : Action R string :=
  fun out => Going (receive (descriptor s) (count63 n)) out.
Definition tcp_close {R} (s : Socket) : Action R unit :=
  fun out => match close (descriptor s) with tt => Going tt out end.

Parameter path_file : string -> bool.
Parameter path_directory : string -> bool.
Parameter path_symlink : string -> bool.
Parameter directory_entries : string -> list string.
Parameter canonical_path : string -> string.
Parameter path_size : string -> PrimInt63.int.
Parameter create_directory : string -> unit.
Parameter delete_file : string -> unit.
Parameter delete_directory : string -> unit.
Parameter move_path : string -> string -> unit.
Parameter append_text : string -> string -> unit.
Parameter shrink_file : string -> PrimInt63.int -> bool.

Extract Constant path_file => "Rocq_host_io.is_file".
Extract Constant path_directory => "Rocq_host_io.is_directory".
Extract Constant path_symlink => "Rocq_host_io.is_symlink".
Extract Constant directory_entries => "Rocq_host_io.list_directory".
Extract Constant canonical_path => "Rocq_host_io.real_path".
Extract Constant path_size => "Rocq_host_io.file_size".
Extract Constant create_directory => "Rocq_host_io.make_directory".
Extract Constant delete_file => "Unix.unlink".
Extract Constant delete_directory => "Unix.rmdir".
Extract Constant move_path => "Unix.rename".
Extract Constant append_text => "Rocq_host_io.append_file".
Extract Constant shrink_file => "Rocq_host_io.try_truncate_file".

Definition is_file {R} (path : string) : Action R bool :=
  fun out => Going (path_file path) out.
Definition is_directory {R} (path : string) : Action R bool :=
  fun out => Going (path_directory path) out.
Definition is_symlink {R} (path : string) : Action R bool :=
  fun out => Going (path_symlink path) out.
Definition list_directory {R} (path : string) : Action R (list string) :=
  fun out => Going (directory_entries path) out.
Definition real_path {R} (path : string) : Action R string :=
  fun out => Going (canonical_path path) out.
Definition file_size {R} (path : string) : Action R Z :=
  fun out => Going (Uint63.to_Z (path_size path)) out.
Definition make_directory {R} (path : string) : Action R unit :=
  fun out => match create_directory path with tt => Going tt out end.
Definition remove_file {R} (path : string) : Action R unit :=
  fun out => match delete_file path with tt => Going tt out end.
Definition remove_directory {R} (path : string) : Action R unit :=
  fun out => match delete_directory path with tt => Going tt out end.
Definition rename_path {R} (path destination : string) : Action R unit :=
  fun out => match move_path path destination with tt => Going tt out end.
Definition append_file {R} (path contents : string) : Action R unit :=
  fun out => match append_text path contents with tt => Going tt out end.
Definition try_truncate_file {R} (path : string) (size : Z) : Action R bool :=
  fun out => Going (if ((0 <=? size) && (size <=? 9007199254740991))%Z
                    then shrink_file path (Uint63.of_Z size) else false) out.

Parameter input_octet : unit -> option PrimInt63.int.
Parameter output_octet : PrimInt63.int -> string -> string.
Parameter terminate : PrimInt63.int -> unit.
Parameter input_character : unit -> string.
Parameter input_line : unit -> string.
Parameter input_file : string -> string.
Parameter input_file_lines : string -> list string.
Parameter output_file : string -> string -> unit.
Parameter input_bytes : string -> list PrimInt63.int.
Parameter output_bytes : string -> list PrimInt63.int -> unit.
Parameter output_error : string -> unit.
Parameter argv : bool -> list string.
Parameter draw_below : PrimInt63.int -> PrimInt63.int.

Definition read_byte {Result} (_ : unit) : Action Result Z :=
  fun output =>
    let value := match input_octet tt with
                 | Some b => Uint63.to_Z b
                 | None => (-1)%Z
                 end in
    Going value output.
Definition write_byte {Result} (b : Z) : Action Result unit :=
  fun output => Going tt (output_octet (Uint63.of_Z (Z.modulo b 256)) output).
Definition exit_status (status : Z) : unit := terminate (Uint63.of_Z status).

Definition read_character {Result} (_ : unit) : Action Result string :=
  fun output => Going (input_character tt) output.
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
Definition read_file_bytes {Result} (path : string) : Action Result (list Z) :=
  fun output => Going (List.map Uint63.to_Z (input_bytes path)) output.
Definition write_file_bytes {Result} (path : string) (contents : list Z) : Action Result unit :=
  let byte := fun b => Uint63.of_Z (if (0 <=? b) && (b <=? 255) then b else 256) in
  fun output => match output_bytes path (List.map byte contents) with tt => Going tt output end.
Definition print_error {Result} (text : string) : Action Result unit :=
  fun output => match output_error text with tt => Going tt output end.
Definition print_error_line {Result} (text : string) : Action Result unit :=
  print_error (text ++ line_end).
Definition random_below {Result} (limit : Z) : Action Result Z :=
  fun output =>
    let bound := Uint63.of_Z
      (if ((1 <=? limit) && (limit <=? 2147483647))%Z then limit else 0%Z) in
    Going (Uint63.to_Z (draw_below bound)) output.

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

Inductive LoopExit (Result State : Type) :=
  | break_loop : State -> LoopExit Result State
  | return_from_loop : Result -> LoopExit Result State.
Arguments break_loop {Result State}.
Arguments return_from_loop {Result State}.

#[bypass_check(guard)]
Fixpoint loop_while_break {Result State} (condition : State -> Action Result bool)
  (body : State -> Action (LoopExit Result State) State) (state : State)
  (output : string) {struct output} : Outcome Result State :=
  bind (condition state) (fun flag =>
    if flag then fun written =>
      match body state written with
      | Going next contents => loop_while_break condition body next contents
      | Returned (break_loop final) contents => Going final contents
      | Returned (return_from_loop result) contents => Returned result contents
      end
    else pure state) output.

Fixpoint for_each_text {Result State} (items : list string)
  (body : string -> State -> Action Result State) (state : State)
  : Action Result State :=
  match items with
  | [] => pure state
  | first :: rest => bind (body first state) (for_each_text rest body)
  end.

(* The ordinary iterators already stop on Returned. Consume just the
   innermost break here and forward a function return to the caller. *)
Definition finish_loop {Result State}
  (action : Action (LoopExit Result State) State) : Action Result State :=
  fun output =>
    match action output with
    | Going final contents | Returned (break_loop final) contents => Going final contents
    | Returned (return_from_loop result) contents => Returned result contents
    end.

Definition for_range_break {Result State} (start finish : Z)
  (body : Z -> State -> Action (LoopExit Result State) State) (state : State)
  : Action Result State :=
  finish_loop (for_range start finish body state).

Definition for_each_text_break {Result State} (items : list string)
  (body : string -> State -> Action (LoopExit Result State) State) (state : State)
  : Action Result State :=
  finish_loop (for_each_text items body state).

#[export] Instance default_text_array : Default (list string) := [].

Definition text_filled (length : Z) (value : string) : list string :=
  List.repeat value (Z.to_nat length).
Fixpoint text_with_item_at (array : list string) (index : nat) (value : string)
    : list string :=
  match array, index with
  | nil, _ => nil
  | cons _ rest, O => cons value rest
  | cons first rest, S next => cons first (text_with_item_at rest next value)
  end.
Definition text_with_item (array : list string) (index : Z) (value : string) :=
  text_with_item_at array (Z.to_nat index) value.
Definition text_item (array : list string) (index : Z) : string :=
  List.nth (Z.to_nat index) array EmptyString.
Definition text_size (array : list string) : Z := Z.of_nat (List.length array).

Extract Constant input_octet => "Rocq_host_io.read_byte".
Extract Constant output_octet => "Rocq_host_io.write_byte".
Extract Constant terminate => "Rocq_host_io.exit_status".
Extract Constant input_character => "Rocq_host_io.read_character".
Extract Constant input_line => "Rocq_host_io.read_line".
Extract Constant input_file => "Rocq_host_io.read_file".
Extract Constant input_file_lines => "Rocq_host_io.read_file_lines".
Extract Constant output_file => "Rocq_host_io.write_file".
Extract Constant input_bytes => "Rocq_host_io.read_file_bytes".
Extract Constant output_bytes => "Rocq_host_io.write_file_bytes".
Extract Constant output_error => "Rocq_host_io.write_error".
Extract Constant argv => "Rocq_host_io.process_arguments".
Extract Constant draw_below => "Rocq_host_io.random_below".


(* Use one typed table in the extracted program. The calls occur inside the
   action so a bind orders mutations before subsequent reads. *)
Inductive element :=
  | IntegerElement (v : Z)
  | TextElement (v : string)
  | BooleanElement (v : bool)
  | RealElement (v : PrimFloat.float).
Parameter table : Type -> Type.
Parameter rows : table element.
Parameter new_row : table element -> unit -> PrimInt63.int.
Parameter row_size : table element -> PrimInt63.int -> PrimInt63.int.
Parameter put : table element -> PrimInt63.int -> string -> element -> unit.
Parameter lookup : table element -> PrimInt63.int -> string -> element.
Parameter has_key : table element -> PrimInt63.int -> string -> bool.
Parameter keys : table element -> PrimInt63.int -> list string.
Parameter push enqueue : table element -> PrimInt63.int -> element -> unit.
Parameter peek : table element -> PrimInt63.int -> bool -> element.
Parameter bad_type : forall {T : Type}, unit -> T.
Extract Constant table "'a" => "'a Rocq_host_io.table".
Extract Constant rows => "(Hashtbl.create 16)".
Extract Constant new_row => "Rocq_host_io.collection_create".
Extract Constant row_size => "Rocq_host_io.collection_size".
Extract Constant put => "Rocq_host_io.map_set".
Extract Constant lookup => "Rocq_host_io.map_get".
Extract Constant has_key => "Rocq_host_io.map_has".
Extract Constant keys => "Rocq_host_io.map_keys".
Extract Constant push => "Rocq_host_io.push".
Extract Constant enqueue => "Rocq_host_io.enqueue".
Extract Constant peek => "Rocq_host_io.peek".
Extract Constant bad_type => "(fun () -> failwith ""collection type mismatch"")".

Definition map_create {R} (_ : unit) : Action R Z :=
  fun out => Going (Uint63.to_Z (new_row rows tt)) out.
Definition map_size {R} (id : Z) : Action R Z :=
  fun out => Going (Uint63.to_Z (row_size rows (Uint63.of_Z id))) out.
Definition map_keys {R} (id : Z) : Action R (list string) :=
  fun out => Going (keys rows (Uint63.of_Z id)) out.
Definition map_has {R} (id : Z) (key : string) : Action R bool :=
  fun out => Going (has_key rows (Uint63.of_Z id) key) out.
Definition stack_create {R} := @map_create R.
Definition queue_create {R} := @map_create R.
Definition stack_size {R} := @map_size R.
Definition queue_size {R} := @map_size R.

Definition as_integer (item : element) : Z :=
  match item with IntegerElement v => v | _ => bad_type tt end.
Definition map_set {R} (id : Z) (key : string) (v : Z) : Action R unit :=
  fun out => Going (put rows (Uint63.of_Z id) key (IntegerElement v)) out.
Definition stack_push {R} (id : Z) (v : Z) : Action R unit :=
  fun out => Going (push rows (Uint63.of_Z id) (IntegerElement v)) out.
Definition queue_enqueue {R} (id : Z) (v : Z) : Action R unit :=
  fun out => Going (enqueue rows (Uint63.of_Z id) (IntegerElement v)) out.
Definition map_get {R} (id : Z) (key : string) : Action R Z :=
  fun out => Going (as_integer (lookup rows (Uint63.of_Z id) key)) out.
Definition stack_peek {R} (id : Z) : Action R Z :=
  fun out => Going (as_integer (peek rows (Uint63.of_Z id) false)) out.
Definition stack_pop {R} (id : Z) : Action R Z :=
  fun out => Going (as_integer (peek rows (Uint63.of_Z id) true)) out.
Definition queue_peek {R} := @stack_peek R.
Definition queue_dequeue {R} := @stack_pop R.

Definition as_text (item : element) : string :=
  match item with TextElement v => v | _ => bad_type tt end.
Definition map_set_text {R} (id : Z) (key : string) (v : string) : Action R unit :=
  fun out => Going (put rows (Uint63.of_Z id) key (TextElement v)) out.
Definition stack_push_text {R} (id : Z) (v : string) : Action R unit :=
  fun out => Going (push rows (Uint63.of_Z id) (TextElement v)) out.
Definition queue_enqueue_text {R} (id : Z) (v : string) : Action R unit :=
  fun out => Going (enqueue rows (Uint63.of_Z id) (TextElement v)) out.
Definition map_get_text {R} (id : Z) (key : string) : Action R string :=
  fun out => Going (as_text (lookup rows (Uint63.of_Z id) key)) out.
Definition stack_peek_text {R} (id : Z) : Action R string :=
  fun out => Going (as_text (peek rows (Uint63.of_Z id) false)) out.
Definition stack_pop_text {R} (id : Z) : Action R string :=
  fun out => Going (as_text (peek rows (Uint63.of_Z id) true)) out.
Definition queue_peek_text {R} := @stack_peek_text R.
Definition queue_dequeue_text {R} := @stack_pop_text R.

Definition as_boolean (item : element) : bool :=
  match item with BooleanElement v => v | _ => bad_type tt end.
Definition map_set_boolean {R} (id : Z) (key : string) (v : bool) : Action R unit :=
  fun out => Going (put rows (Uint63.of_Z id) key (BooleanElement v)) out.
Definition stack_push_boolean {R} (id : Z) (v : bool) : Action R unit :=
  fun out => Going (push rows (Uint63.of_Z id) (BooleanElement v)) out.
Definition queue_enqueue_boolean {R} (id : Z) (v : bool) : Action R unit :=
  fun out => Going (enqueue rows (Uint63.of_Z id) (BooleanElement v)) out.
Definition map_get_boolean {R} (id : Z) (key : string) : Action R bool :=
  fun out => Going (as_boolean (lookup rows (Uint63.of_Z id) key)) out.
Definition stack_peek_boolean {R} (id : Z) : Action R bool :=
  fun out => Going (as_boolean (peek rows (Uint63.of_Z id) false)) out.
Definition stack_pop_boolean {R} (id : Z) : Action R bool :=
  fun out => Going (as_boolean (peek rows (Uint63.of_Z id) true)) out.
Definition queue_peek_boolean {R} := @stack_peek_boolean R.
Definition queue_dequeue_boolean {R} := @stack_pop_boolean R.

Definition as_real (item : element) : PrimFloat.float :=
  match item with RealElement v => v | _ => bad_type tt end.
Definition map_set_real {R} (id : Z) (key : string) (v : PrimFloat.float) : Action R unit :=
  fun out => Going (put rows (Uint63.of_Z id) key (RealElement v)) out.
Definition stack_push_real {R} (id : Z) (v : PrimFloat.float) : Action R unit :=
  fun out => Going (push rows (Uint63.of_Z id) (RealElement v)) out.
Definition queue_enqueue_real {R} (id : Z) (v : PrimFloat.float) : Action R unit :=
  fun out => Going (enqueue rows (Uint63.of_Z id) (RealElement v)) out.
Definition map_get_real {R} (id : Z) (key : string) : Action R PrimFloat.float :=
  fun out => Going (as_real (lookup rows (Uint63.of_Z id) key)) out.
Definition stack_peek_real {R} (id : Z) : Action R PrimFloat.float :=
  fun out => Going (as_real (peek rows (Uint63.of_Z id) false)) out.
Definition stack_pop_real {R} (id : Z) : Action R PrimFloat.float :=
  fun out => Going (as_real (peek rows (Uint63.of_Z id) true)) out.
Definition queue_peek_real {R} := @stack_peek_real R.
Definition queue_dequeue_real {R} := @stack_pop_real R.

End HostIO.

(* Emit stdout in action order, including prompts before a blocking read. *)
Extract Constant print => "(fun text output -> print_string text; flush stdout; Going ((), output))".
Unset Extraction Optimize.
Set Warnings "-extraction-default-directory".
