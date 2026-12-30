program Main;
uses CommonLibrary;

function utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(Value: Int64): Int64;
var
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64;
begin
    utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := MapCreate();
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag', 0);
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.value', Value);
    Exit(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
end;

function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64; Amount: Int64): Int64;
begin
    MapSet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.value', (MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.value') + Amount));
    Exit(0);
end;

function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64): Int64;
begin
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, '.value'));
end;

function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64; utid_75_74_5f_6f_62_6a_5f_61_72_67_31: Int64): Int64;
begin
    if MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag') = 0 then
    begin
        Exit(utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, utid_75_74_5f_6f_62_6a_5f_61_72_67_31));
    end;
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'missing method'));
end;

function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66: Int64): Int64;
begin
    if MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'tag') = 0 then
    begin
        Exit(utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66));
    end;
    Exit(MapGet(utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, 'missing method'));
end;

var
    First: Int64;
    Second: Int64;

begin
    First := utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(3);
    Second := utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32(7);
    utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35(First, 2);
    WriteLn(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(First));
    WriteLn(utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34(Second));
end.
