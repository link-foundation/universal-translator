program Main;
uses CommonLibrary;

var
    Colors: Int64;
    Keys: array of UTF8String;
    Index: Int64;
    Key: String;

begin
    Colors := MapCreate();
    MapSet(Colors, 'red', 3);
    MapSet(Colors, 'blue', 2);
    MapSet(Colors, 'amber', 1);
    Keys := MapKeys(Colors);
    for Index := 0 to Length(Keys) - 1 do
    begin
        Key := Keys[Index];
        WriteLn(Key, ' ', MapGet(Colors, Key));
    end;
end.
