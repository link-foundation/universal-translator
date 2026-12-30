with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35 (Side : Long_Long_Integer) return Long_Long_Integer is
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer;
    begin
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := Map_Create;
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 0);
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side", Side);
        return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66;
    end utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35;

    function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side") * Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".side");
    end utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31;

    function utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35 (Width : Long_Long_Integer; Height : Long_Long_Integer) return Long_Long_Integer is
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer;
    begin
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := Map_Create;
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 1);
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".width", Width);
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".height", Height);
        return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66;
    end utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35;

    function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".width") * Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".height");
    end utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31;

    function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer) return Long_Long_Integer is
    begin
        if Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 then
            return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_36_31_37_32_36_35_36_31 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
        end if;
        if Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 1 then
            return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_31_72_36_31_37_32_36_35_36_31 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
        end if;
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method");
    end utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31;

    procedure Show_Area (Shape : Long_Long_Integer) is
    begin
        Put (utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_31_37_32_36_35_36_31 (Shape), 0); New_Line;
    end Show_Area;

begin
    Show_Area (utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_33_37_31_37_35_36_31_37_32_36_35 (4));
    Show_Area (utid_75_74_5f_6f_62_6a_5f_6e_65_77_35_32_36_35_36_33_37_34_36_31_36_65_36_37_36_63_36_35 (4, 5));
end Main;
