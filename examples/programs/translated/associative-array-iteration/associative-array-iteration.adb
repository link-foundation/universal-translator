with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    Colors : Long_Long_Integer;
    Key : Unbounded_String;

begin
    Colors := Map_Create;
    Map_Set (Colors, Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("red")), 3);
    Map_Set (Colors, Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("blue")), 2);
    Map_Set (Colors, Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String ("amber")), 1);
    declare
        Keys : constant Text_Array := Map_Keys (Colors);
    begin
        for Index in Long_Long_Integer range 0 .. Keys'Length - 1 loop
            Key := Keys (Index);
            Put (Ada.Strings.Unbounded.To_String (Key)); Put (Ada.Strings.Unbounded.To_String (Ada.Strings.Unbounded.To_Unbounded_String (" "))); Put (Map_Get (Colors, Ada.Strings.Unbounded.To_String (Key)), 0); New_Line;
        end loop;
    end;
end Main;
