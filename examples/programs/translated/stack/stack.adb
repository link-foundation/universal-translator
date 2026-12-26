with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    Stack : Long_Long_Integer;

begin
    Stack := Stack_Create;
    Stack_Push (Stack, 1);
    Stack_Push (Stack, 2);
    Put (Stack_Peek (Stack), 0); New_Line;
    Put (Stack_Pop (Stack), 0); New_Line;
    Put (Stack_Pop (Stack), 0); New_Line;
    Put (Stack_Size (Stack), 0); New_Line;
end Main;
