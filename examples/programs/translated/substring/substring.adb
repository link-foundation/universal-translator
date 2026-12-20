-- Extract a range by scalar position

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    -- Universal Translator Unicode scalar operation: ut_scalar_slice
    function ut_scalar_slice (Text : String; First, Last : Long_Long_Integer) return String is
        package UTF8 renames Ada.Strings.UTF_Encoding.Wide_Wide_Strings;
        Scalars : constant Wide_Wide_String := UTF8.Decode (" " & Text);
        Low : constant Long_Long_Integer := Long_Long_Integer'Max (First, 0);
        High : constant Long_Long_Integer := Long_Long_Integer'Min (Last, Scalars'Length - 1);
    begin
        if High <= Low then
            return "";
        end if;
        return UTF8.Encode (Scalars (Scalars'First + 1 + Natural (Low) .. Scalars'First + Natural (High)));
    end ut_scalar_slice;

    Input : Unbounded_String;

begin
    Input := Ada.Strings.Unbounded.To_Unbounded_String ("a😀éz");
    Put_Line (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String (ut_scalar_slice(Ada.Strings.Unbounded.To_String (Input), 1, 4))));
    Put_Line (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String (ut_scalar_slice(Ada.Strings.Unbounded.To_String (Input), -2, 2))));
    Put_Line (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String (ut_scalar_slice(Ada.Strings.Unbounded.To_String (Input), 4, 2))));
end Main;
