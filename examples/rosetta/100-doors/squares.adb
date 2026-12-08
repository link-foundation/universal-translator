with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Decimal_IO is new Integer_IO (Long_Long_Integer);
   use Decimal_IO;
   Root : Long_Long_Integer := 1;
begin
   while Root <= 10 loop
      Put (Root * Root, 0);
      New_Line;
      Root := Root + 1;
   end loop;
end Main;
