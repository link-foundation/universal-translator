-- Read and print one line supplied on standard input.

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Common_Library;

procedure Main is
    Line : Unbounded_String;

begin
    Line := Ada.Strings.Unbounded.To_Unbounded_String (Common_Library.Read_Line);
    Put_Line (Ada.Strings.Unbounded.To_String (Line));
end Main;
