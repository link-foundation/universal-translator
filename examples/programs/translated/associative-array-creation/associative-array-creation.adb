with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    Colors : Long_Long_Integer;

begin
    Colors := Map_Create;
    Map_Set (Colors, "blue", 2);
    Map_Set (Colors, "red", 1);
    Map_Set (Colors, "blue", 3);
    Put (Map_Size (Colors), 0); New_Line;
    Put (Map_Get (Colors, "blue"), 0); New_Line;
end Main;
