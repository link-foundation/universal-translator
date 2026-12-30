with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    Queue : Long_Long_Integer;

begin
    Queue := Queue_Create;
    Queue_Enqueue (Queue, 1);
    Queue_Enqueue (Queue, 2);
    Put (Queue_Peek (Queue), 0); New_Line;
    Put (Queue_Dequeue (Queue), 0); New_Line;
    Put (Queue_Dequeue (Queue), 0); New_Line;
    Put (Queue_Size (Queue), 0); New_Line;
end Main;
