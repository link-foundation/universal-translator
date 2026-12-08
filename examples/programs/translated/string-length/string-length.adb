-- Count the scalar values in a text

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    -- Universal Translator Unicode scalar operation: ut_scalar_length
    function ut_scalar_length (Text : String) return Long_Long_Integer is
    begin
        return Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Text)'Length - 1;
    end ut_scalar_length;

    Input : Unbounded_String;

begin
    Input := Ada.Strings.Unbounded.To_Unbounded_String ("a😀é");
    Put (ut_scalar_length(Ada.Strings.Unbounded.To_String (Input)), 0); New_Line;
    Put (ut_scalar_length(Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String (""))), 0); New_Line;
end Main;
