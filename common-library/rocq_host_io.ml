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

let process_arguments include_program =
  match include_program, Array.to_list Sys.argv with
  | false, _ :: arguments -> arguments
  | _, arguments -> arguments
