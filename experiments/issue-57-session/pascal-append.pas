{ Check that dynamic array insertion appends one element even when it
  references an existing item and the array has to move. }
program AppendValues;
{$codepage utf8}
var
    Values: array of Int64;
    Texts: array of UTF8String;
    Reals: array of Double;
begin
    Values := [];
    System.Insert(9, Values, System.Length(Values));
    System.Insert(Values[0] + 1, Values, System.Length(Values));
    System.Insert(Values[1], Values, System.Length(Values));
    if Values[2] <> 10 then Halt(1);
    Texts := ['é'];
    System.Insert(Texts[0], Texts, System.Length(Texts));
    Reals := [];
    System.Insert(1.5, Reals, System.Length(Reals));
    WriteLn(Values[0], ' ', Values[1], ' ', Texts[0], ' ', Texts[1], ' ', Reals[0]:0:1);
end.
