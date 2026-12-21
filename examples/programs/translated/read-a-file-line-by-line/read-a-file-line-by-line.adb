-- Print each line of a UTF-8 file.

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Common_Library; use Common_Library;

procedure Main is
    Line : Unbounded_String;

begin
    declare
        Lines : constant Text_Array := Common_Library.Read_File_Lines (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("input.txt")));
    begin
        for Index in Long_Long_Integer range 0 .. Lines'Length - 1 loop
            Line := Lines (Index);
            Put_Line (Ada.Strings.Unbounded.To_String (Line));
        end loop;
    end;
end Main;
