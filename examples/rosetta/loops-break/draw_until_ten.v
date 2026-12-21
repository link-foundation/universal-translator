Load rocq_runtime.
Load common_library_io.

Definition main (_ : unit) : Action unit unit := (
  HostIO.loop_while_break (fun _ => pure true) (fun _ =>
    chosen <- HostIO.random_below 20 ;;
    print_line (show chosen) ;;
    (if chosen =? 10 then
       stop (HostIO.break_loop tt)
     else pure tt) ;;
    other <- HostIO.random_below 20 ;;
    print_line (show other) ;;
    pure tt) tt ;;
  pure tt).

Extraction "extracted.ml" main.
