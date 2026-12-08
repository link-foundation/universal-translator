program Triangle;
var
  Length, Position: Integer;
begin
  for Length := 1 to 5 do
  begin
    for Position := 1 to Length do
      Write('*');
    WriteLn('');
  end;
end.
