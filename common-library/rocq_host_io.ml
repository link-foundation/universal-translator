let trim_cr line =
  let length = String.length line in
  if length > 0 && line.[length - 1] = '\r' then String.sub line 0 (length - 1)
  else line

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
