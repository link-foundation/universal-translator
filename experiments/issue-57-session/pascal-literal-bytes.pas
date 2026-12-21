program LiteralBytes;

procedure Inspect(const Value: {$ifdef Raw}RawByteString{$else}UTF8String{$endif});
var
    Index: Integer;
begin
    for Index := 1 to Length(Value) do Write(Ord(Value[Index]), ' ');
    WriteLn;
end;

begin
    Inspect('á');
    Inspect(System.Concat(ParamStr(1), 'á'));
    WriteLn('á');
end.
