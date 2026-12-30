with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    function utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32 (Value : Long_Long_Integer) return Long_Long_Integer is
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer;
    begin
        utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 := Map_Create;
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag", 0);
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value", Value);
        return utid_75_74_5f_6f_62_6a_5f_73_65_6c_66;
    end utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32;

    function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer; Amount : Long_Long_Integer) return Long_Long_Integer is
    begin
        Map_Set (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value", Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value") + Amount);
        return 0;
    end utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35;

    function utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer) return Long_Long_Integer is
    begin
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, ".value");
    end utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34;

    function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer; utid_75_74_5f_6f_62_6a_5f_61_72_67_31 : Long_Long_Integer) return Long_Long_Integer is
    begin
        if Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 then
            return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_76_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, utid_75_74_5f_6f_62_6a_5f_61_72_67_31);
        end if;
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method");
    end utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35;

    function utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66 : Long_Long_Integer) return Long_Long_Integer is
    begin
        if Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "tag") = 0 then
            return utid_75_74_5f_6f_62_6a_5f_62_6f_64_79_30_72_37_32_36_35_36_31_36_34 (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66);
        end if;
        return Map_Get (utid_75_74_5f_6f_62_6a_5f_73_65_6c_66, "missing method");
    end utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34;

    First : Long_Long_Integer;
    Second : Long_Long_Integer;

begin
    First := utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32 (3);
    Second := utid_75_74_5f_6f_62_6a_5f_6e_65_77_34_33_36_66_37_35_36_65_37_34_36_35_37_32 (7);
    Ut_Object_Discard (utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_36_39_36_65_36_33_37_32_36_35_36_31_37_33_36_35 (First, 2));
    Put (utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34 (First), 0); New_Line;
    Put (utid_75_74_5f_6f_62_6a_5f_63_61_6c_6c_37_32_36_35_36_31_36_34 (Second), 0); New_Line;
end Main;
