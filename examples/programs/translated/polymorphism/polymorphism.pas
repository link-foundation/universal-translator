program Main;
uses CommonLibrary;

function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35(Side: Int64): Int64;
var
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64;
begin
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := MapCreate();
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag', 0);
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.side', Side);
    Exit(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
end;

function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64): Int64;
begin
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.side') * MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.side'));
end;

function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35(Width: Int64; Height: Int64): Int64;
var
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64;
begin
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := MapCreate();
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag', 1);
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.width', Width);
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.height', Height);
    Exit(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
end;

function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64): Int64;
begin
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.width') * MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.height'));
end;

function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64): Int64;
begin
    if MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag') = 0 then
    begin
        Exit(utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66));
    end;
    if MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag') = 1 then
    begin
        Exit(utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66));
    end;
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'missing method'));
end;

procedure ShowArea(Shape: Int64);
begin
    WriteLn(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31(Shape));
end;

begin
    ShowArea(utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35(4));
    ShowArea(utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35(4, 5));
end.
