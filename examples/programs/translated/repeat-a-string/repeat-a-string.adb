with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;

procedure Main is
    -- Repeat a text a given number of times
    function Repeat (Text : Unbounded_String; Count : Long_Long_Integer) return Unbounded_String is
        Result : Unbounded_String;
    begin
        Result := Ada.Strings.Unbounded.To_Unbounded_String ("");
        for Index in Long_Long_Integer range 0 .. Count - 1 loop
            Result := (Result & Text);
        end loop;
        return Result;
    end Repeat;

begin
    Put_Line (Ada.Strings.Unbounded.To_String (Repeat (Ada.Strings.Unbounded.To_Unbounded_String ("ha"), 5)));
    Put_Line (Ada.Strings.Unbounded.To_String (Repeat (Ada.Strings.Unbounded.To_Unbounded_String ("*"), 3)));
end Main;
