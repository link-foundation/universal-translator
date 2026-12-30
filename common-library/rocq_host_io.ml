let trim_cr line =
  let length = String.length line in
  if length > 0 && line.[length - 1] = '\r' then String.sub line 0 (length - 1)
  else line

let read_byte () =
  match input_byte stdin with
  | value -> Some (Uint63.of_int64 (Int64.of_int value))
  | exception End_of_file -> None

let write_byte value output =
  output_byte stdout (Int64.to_int (Uint63.to_int64 value));
  flush stdout;
  output

let exit_status value = exit (Int64.to_int (Uint63.to_int64 value))

let read_character () =
  match input_byte stdin with
  | exception End_of_file -> ""
  | first ->
      let width =
        if first < 0x80 then 1
        else if first < 0xc2 || first > 0xf4 then failwith "invalid UTF-8"
        else if first < 0xe0 then 2
        else if first < 0xf0 then 3
        else 4
      in
      let bytes = Bytes.create width in
      Bytes.set_uint8 bytes 0 first;
      really_input stdin bytes 1 (width - 1);
      if not (Bytes.is_valid_utf_8 bytes) then failwith "invalid UTF-8";
      Bytes.to_string bytes

let read_line () =
  let line = Buffer.create 128 in
  let rec read () =
    match input_char stdin with
    | '\n' -> trim_cr (Buffer.contents line)
    | char -> Buffer.add_char line char; read ()
    | exception End_of_file -> Buffer.contents line
  in
  read ()

let read_file path =
  let input = open_in_bin path in
  Fun.protect ~finally:(fun () -> close_in_noerr input) (fun () ->
    really_input_string input (in_channel_length input))

let read_file_lines path =
  let rec trim_terminated lines = function
    | [""] | [] -> List.rev lines
    | [last] -> List.rev (last :: lines)
    | first :: rest -> trim_terminated (trim_cr first :: lines) rest
  in
  trim_terminated [] (String.split_on_char '\n' (read_file path))

let write_file path contents =
  let output = open_out_bin path in
  Fun.protect ~finally:(fun () -> close_out_noerr output) (fun () ->
    output_string output contents;
    flush output)

let append_file path contents =
  let output = open_out_gen [Open_wronly; Open_creat; Open_append; Open_binary] 0o666 path in
  Fun.protect ~finally:(fun () -> close_out_noerr output) (fun () ->
    output_string output contents;
    flush output)

let has_kind stat kind path =
  try (stat path).Unix.st_kind = kind with
  | Unix.Unix_error ((Unix.ENOENT | Unix.ENOTDIR), _, _) -> false

let is_file = has_kind Unix.stat Unix.S_REG
let is_directory = has_kind Unix.stat Unix.S_DIR
let is_symlink = has_kind Unix.lstat Unix.S_LNK

let path_text path =
  if not (String.is_valid_utf_8 path) then failwith "Expected a UTF-8 path";
  path

let list_directory path =
  Sys.readdir path |> Array.to_list |> List.map path_text |> List.sort String.compare

let real_path path = path_text (Unix.realpath path)
let file_size path = Uint63.of_int64 (Unix.LargeFile.stat path).st_size

let make_directory path =
  try Unix.mkdir path 0o777 with
  | Unix.Unix_error (Unix.EEXIST, _, _) when is_directory path -> ()

let try_truncate_file path count =
  let size = Uint63.to_int64 count in
  try
    let fd = Unix.openfile path [Unix.O_WRONLY; Unix.O_NONBLOCK] 0 in
    Fun.protect ~finally:(fun () -> Unix.close fd) (fun () ->
      let info = Unix.LargeFile.fstat fd in
      if info.st_kind <> Unix.S_REG || size >= info.st_size then false
      else (Unix.LargeFile.ftruncate fd size; true))
  with Unix.Unix_error _ | Invalid_argument _ -> false

let read_file_bytes path =
  let bytes = read_file path in
  List.init (String.length bytes) (fun i ->
    Uint63.of_int64 (Int64.of_int (Char.code bytes.[i])))

let write_file_bytes path contents =
  let bytes = Buffer.create 128 in
  List.iter (fun byte ->
    let value = Uint63.to_int64 byte in
    if value < 0L || value > 255L then invalid_arg "invalid unsigned byte";
    Buffer.add_char bytes (Char.chr (Int64.to_int value))) contents;
  write_file path (Buffer.contents bytes)

let write_error contents =
  output_string stderr contents;
  flush stderr

let process_arguments include_program =
  match include_program, Array.to_list Sys.argv with
  | false, _ :: arguments -> arguments
  | _, arguments -> arguments

let random_state = lazy (Random.State.make_self_init ())

let replay = lazy (
  match Sys.getenv_opt "UT_NATIVE_RANDOM_PROGRESS" with
  | None -> None
  | Some path ->
    let bound = Sys.getenv "UT_NATIVE_RANDOM_BOUND" |> Int64.of_string in
    let draws = match Sys.getenv "UT_NATIVE_RANDOM_VALUES" with
      | "" -> []
      | values -> String.split_on_char ',' values |> List.map Int64.of_string in
    Some (path, bound, ref draws))

let record_random_request path marker =
  let output = open_out_gen [Open_wronly; Open_append; Open_binary] 0o600 path in
  Fun.protect ~finally:(fun () -> close_out_noerr output) (fun () ->
    output_char output marker;
    flush output)

let random_below limit =
  let bound = Uint63.to_int64 limit in
  if bound < 1L || bound > 2147483647L then invalid_arg "invalid bounded random draw";
  let draw = match Lazy.force replay with
    | None -> Random.State.int64 (Lazy.force random_state) bound
    | Some (path, expected, remaining) ->
      if bound <> expected then (
        record_random_request path 'B';
        failwith "random draw bound differs from fixture");
      match !remaining with
      | [] ->
        record_random_request path 'E';
        failwith "random draw after fixture exhaustion"
      | draw :: rest ->
        record_random_request path '+';
        remaining := rest;
        draw in
  Uint63.of_int64 draw

(* Handle-indexed, typed rows. Keys are strings, ordered by UTF-8 bytes. *)
type 'a table = (int64, (string * 'a) list) Hashtbl.t

let collection_create rows () =
  let id = Int64.of_int (Hashtbl.length rows) in
  Hashtbl.add rows id [];
  Uint63.of_int64 id

let row rows id = Hashtbl.find rows (Uint63.to_int64 id)
let store rows id values = Hashtbl.replace rows (Uint63.to_int64 id) values
let collection_size rows id = Uint63.of_int64 (Int64.of_int (List.length (row rows id)))

let map_set rows id key value =
  store rows id ((key, value) :: List.remove_assoc key (row rows id))

let map_get rows id key = List.assoc key (row rows id)
let map_has rows id key = List.mem_assoc key (row rows id)
let map_keys rows id = List.sort String.compare (List.map fst (row rows id))

let push rows id value = store rows id (("", value) :: row rows id)
let enqueue rows id value = store rows id (row rows id @ ["", value])

let peek rows id remove =
  match row rows id with
  | [] -> failwith "empty collection"
  | (_, value) :: tail ->
      if remove then store rows id tail;
      value

type 'a worker = Thread.t * ('a, exn) result option ref

let thread_start f =
  let result = ref None in
  let run () = result := Some (try Ok (f ()) with e -> Error e) in
  (Thread.create run (), result)

let thread_join (thread, result) =
  Thread.join thread;
  match !result with
  | Some (Ok answer) -> answer
  | Some (Error e) -> raise e
  | None -> failwith "missing worker result"

let tcp_open start host port =
  let port = Int64.to_int (Uint63.to_int64 port) in
  if port < 0 || port > 65535 then invalid_arg "invalid TCP port";
  let addr = Unix.ADDR_INET (Unix.inet_addr_of_string host, port) in
  let s = Unix.socket (Unix.domain_of_sockaddr addr) Unix.SOCK_STREAM 0 in
  try start s addr; s with e -> Unix.close s; raise e

let tcp_listen = tcp_open (fun s addr -> Unix.bind s addr; Unix.listen s 64)
let tcp_connect = tcp_open Unix.connect

let tcp_port s =
  match Unix.getsockname s with
  | Unix.ADDR_INET (_, port) -> Uint63.of_int64 (Int64.of_int port)
  | _ -> invalid_arg "expected TCP socket"

let tcp_send s text =
  let bytes = Bytes.of_string text in
  let rec send offset =
    let remaining = Bytes.length bytes - offset in
    if remaining > 0 then (
      let n = Unix.send s bytes offset remaining [] in
      if n = 0 then raise End_of_file;
      send (offset + n))
  in send 0

let tcp_receive s count =
  let size = Int64.to_int (Uint63.to_int64 count) in
  if size < 0 || size > 2147483647 then invalid_arg "invalid receive length";
  let buf = Buffer.create (min 65536 size) in
  let bytes = Bytes.create (min 65536 size) in
  let rec recv remaining =
    if remaining = 0 then Buffer.contents buf
    else
      let n = Unix.recv s bytes 0 (min remaining (Bytes.length bytes)) [] in
      if n = 0 then raise End_of_file;
      Buffer.add_subbytes buf bytes 0 n;
      recv (remaining - n)
  in recv size
