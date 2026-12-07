-- Count the scalar values in a text

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    -- Universal Translator Unicode scalar operation: ut_scalar_length
    function ut_scalar_length (Text : String) return Long_Long_Integer is
    begin
        return Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Text)'Length - 1;
    end ut_scalar_length;

    Input : String;

begin
    Input := "a😀é";
    Put (ut_scalar_length(Input), 0); New_Line;
    Put (ut_scalar_length(""), 0); New_Line;
end Main;
