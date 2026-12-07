with Ada.Text_IO; use Ada.Text_IO;

procedure Ada_Initialized_Locals is
   package Number_IO is new Integer_IO (Long_Long_Integer);
   use Number_IO;

   function Scale (Input : Long_Long_Integer) return Long_Long_Integer is
      Shifted : Long_Long_Integer := Input + 2;
      Doubled : constant Long_Long_Integer := Shifted * 2;
   begin
      Shifted := Doubled + 1;
      return Shifted;
   end Scale;

   Bonus : constant Long_Long_Integer := 3;
begin
   Put (Scale (4) + Bonus, 0); New_Line;
end Ada_Initialized_Locals;
