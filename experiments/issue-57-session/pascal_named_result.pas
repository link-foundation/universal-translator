program Main;

function Score(Input, Pascal_Result: Int64): Int64;
begin
  sCoRe := Input + Pascal_Result;
  if Input = 3 then
    Exit;
  WriteLn(Input);
  Score := sCORE + Input;
end;

begin
  WriteLn(Score(3, 2));
  WriteLn(Score(7, 2));
end.
