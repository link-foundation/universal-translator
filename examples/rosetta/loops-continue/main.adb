with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Decimal_IO is new Integer_IO (Long_Long_Integer);
   use Decimal_IO;
begin
   for Index in Long_Long_Integer range 1 .. 10 loop
      Put (Index, 0);
      if Index rem 5 = 0 then
         New_Line;
      else
         Put (", ");
      end if;
   end loop;
end Main;
