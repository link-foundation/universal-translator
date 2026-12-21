-- Reverse the scalar values in a text

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    type Text_Array is array (Long_Long_Integer range <>) of Unbounded_String;

    -- Universal Translator Unicode scalar operation: ut_scalar_characters
    function ut_scalar_characters (Text : String) return Text_Array is
        package UTF8 renames Ada.Strings.UTF_Encoding.Wide_Wide_Strings;
        Scalars : constant Wide_Wide_String := UTF8.Decode (" " & Text);
        Result : Text_Array (0 .. Scalars'Length - 2);
    begin
        for Index in Result'Range loop
            Result (Index) := Ada.Strings.Unbounded.To_Unbounded_String (UTF8.Encode ([Scalars (Scalars'First + 1 + Natural (Index))]));
        end loop;
        return Result;
    end ut_scalar_characters;

    Input : Unbounded_String;
    Reversed : Unbounded_String;
    Scalar : Unbounded_String;

begin
    Input := Ada.Strings.Unbounded.To_Unbounded_String ("a😀é");
    Reversed := Ada.Strings.Unbounded.To_Unbounded_String ("");
    declare
        Characters : constant Text_Array := ut_scalar_characters(Ada.Strings.Unbounded.To_String (Input));
    begin
        for Index in Long_Long_Integer range 0 .. Characters'Length - 1 loop
            Scalar := Characters (Index);
            Reversed := (Scalar & Reversed);
        end loop;
        Put_Line (Ada.Strings.Unbounded.To_String (Reversed));
    end;
end Main;
