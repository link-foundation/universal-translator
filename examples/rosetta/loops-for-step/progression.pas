program Progression;
var
  Term: Int64;
begin
  Term := -4;
  while Term <= 7 do
  begin
    WriteLn(Term);
    Term := Term + 3;
  end;

  Term := 0;
  while Term <= 10 do
  begin
    WriteLn(Term);
    Term := Term + 5;
  end;
end.
