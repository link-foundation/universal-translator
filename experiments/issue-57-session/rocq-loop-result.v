Definition main : Action unit unit := (
  let remaining : Z := 1024 in
  remaining <- loop_while (fun remaining => 1 <=? remaining)
    (fun remaining =>
      print_line (show remaining) ;;
      pure (Z.quot remaining 2)) remaining ;;
  pure tt).
Eval vm_compute in run main.
