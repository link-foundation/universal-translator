-- Copy the entire input file to a new file without changing its bytes.

with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Common_Library;

procedure Main is
    Contents : Unbounded_String;

begin
    Contents := Ada.Strings.Unbounded.To_Unbounded_String (Common_Library.Read_File (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("input.txt"))));
    Common_Library.Write_File (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("output.txt")), Ada.Strings.Unbounded.To_String (Contents));
end Main;
