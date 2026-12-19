// Compare texts in Unicode scalar order

program Main;
{$codepage utf8}

// Universal Translator Unicode scalar operation: ut_scalar_compare
function ut_scalar_compare(left, right: UTF8String): Int64;
var
    position: Int64;
begin
    for position := 1 to System.Length(left) do
    begin
        if position > System.Length(right) then Exit(1);
        if Ord(left[position]) < Ord(right[position]) then Exit(-1);
        if Ord(left[position]) > Ord(right[position]) then Exit(1);
    end;
    if System.Length(left) < System.Length(right) then Exit(-1);
    Exit(0);
end;

begin
    WriteLn(ut_scalar_compare('😀', ''));
    WriteLn(ut_scalar_compare('cat', 'catalog'));
    WriteLn(ut_scalar_compare('café', 'café'));
    WriteLn(ut_scalar_compare('é', 'é'));
end.
