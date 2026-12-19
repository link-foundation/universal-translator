-- Check if a text reads the same in both directions

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    -- Universal Translator Unicode scalar operation: ut_scalar_length
    function ut_scalar_length (Text : String) return Long_Long_Integer is
    begin
        return Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Text)'Length - 1;
    end ut_scalar_length;

    -- Universal Translator Unicode scalar operation: ut_scalar_at
    function ut_scalar_at (Text : String; Index : Long_Long_Integer) return String is
        package UTF8 renames Ada.Strings.UTF_Encoding.Wide_Wide_Strings;
        Scalars : constant Wide_Wide_String := UTF8.Decode (" " & Text);
    begin
        if Index < 0 or else Index >= Scalars'Length - 1 then
            return "";
        end if;
        return UTF8.Encode ([Scalars (Scalars'First + 1 + Natural (Index))]);
    end ut_scalar_at;

    -- Universal Translator Unicode scalar operation: ut_scalar_compare
    function ut_scalar_compare (Left, Right : String) return Long_Long_Integer is
    begin
        return (if Left < Right then -1 elsif Left > Right then 1 else 0);
    end ut_scalar_compare;

    function Palindrome (Input : Unbounded_String) return Unbounded_String is
        Size : Long_Long_Integer;
        First : Unbounded_String;
        Last : Unbounded_String;
    begin
        Size := ut_scalar_length(Ada.Strings.Unbounded.To_String (Input));
        for Index in Long_Long_Integer range 0 .. Size - 1 loop
            First := Ada.Strings.Unbounded.To_Unbounded_String (ut_scalar_at(Ada.Strings.Unbounded.To_String (Input), Index));
            Last := Ada.Strings.Unbounded.To_Unbounded_String (ut_scalar_at(Ada.Strings.Unbounded.To_String (Input), Size - Index - 1));
            if ut_scalar_compare(Ada.Strings.Unbounded.To_String (First), Ada.Strings.Unbounded.To_String (Last)) /= 0 then
                return Ada.Strings.Unbounded.To_Unbounded_String ("no");
            end if;
        end loop;
        return Ada.Strings.Unbounded.To_Unbounded_String ("yes");
    end Palindrome;

begin
    Put_Line (Ada.Strings.Unbounded.To_String (Palindrome (Ada.Strings.Unbounded.To_Unbounded_String ("😀a😀"))));
    Put_Line (Ada.Strings.Unbounded.To_String (Palindrome (Ada.Strings.Unbounded.To_Unbounded_String ("😀ab"))));
    Put_Line (Ada.Strings.Unbounded.To_String (Palindrome (Ada.Strings.Unbounded.To_Unbounded_String (""))));
end Main;
