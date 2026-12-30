program Main;
uses CommonLibrary;

var
    Colors: Int64;

begin
    Colors := MapCreate();
    MapSet(Colors, 'blue', 2);
    MapSet(Colors, 'red', 1);
    MapSet(Colors, 'blue', 3);
    WriteLn(MapSize(Colors));
    WriteLn(MapGet(Colors, 'blue'));
end.
