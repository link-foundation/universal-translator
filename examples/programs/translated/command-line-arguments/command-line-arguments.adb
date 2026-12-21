-- Print each command-line argument in order.

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Command_Line;

procedure Main is
    type Text_Array is array (Long_Long_Integer range <>) of Unbounded_String;

    -- Universal Translator I/O operation: ut_process_arguments
    function ut_process_arguments (Include_Program : Boolean) return Text_Array is
        use Ada.Command_Line;
        Offset : constant Long_Long_Integer := Boolean'Pos (Include_Program);
        Items : Text_Array (0 .. Long_Long_Integer (Argument_Count) + Offset - 1);
    begin
        if Include_Program then
            Items (0) := Ada.Strings.Unbounded.To_Unbounded_String (Command_Name);
        end if;
        for Index in 1 .. Argument_Count loop
            Items (Long_Long_Integer (Index) + Offset - 1) := Ada.Strings.Unbounded.To_Unbounded_String (Argument (Index));
        end loop;
        return Items;
    end ut_process_arguments;

    Argument : Unbounded_String;

begin
    declare
        Arguments_List : constant Text_Array := ut_process_arguments (False);
    begin
        for Index in Long_Long_Integer range 0 .. Arguments_List'Length - 1 loop
            Argument := Arguments_List (Index);
            Put_Line (Ada.Strings.Unbounded.To_String (Argument));
        end loop;
    end;
end Main;
