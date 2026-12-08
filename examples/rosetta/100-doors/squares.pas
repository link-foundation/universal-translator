program Squares;
var
  Root: Int64;
begin
  Root := 1;
  while Root <= 10 do
  begin
    WriteLn(Root * Root);
    Root := Root + 1;
  end;
end.
