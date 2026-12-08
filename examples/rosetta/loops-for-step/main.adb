with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
   package Decimal_IO is new Integer_IO (Long_Long_Integer);
   use Decimal_IO;
   Term : Long_Long_Integer := -4;
begin
   while Term <= 7 loop
      Put (Term, 0);
      New_Line;
      Term := Term + 3;
   end loop;

   Term := 0;
   while Term <= 10 loop
      Put (Term, 0);
      New_Line;
      Term := Term + 5;
   end loop;
end Main;
