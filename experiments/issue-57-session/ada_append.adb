with Common_Library; use Common_Library;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;
with Ada.Text_IO; use Ada.Text_IO;

procedure Ada_Append is
    type Real_Array is array (Long_Long_Integer range <>) of Long_Float;
    package N is new Common_Library.Growing_Arrays (Long_Long_Integer, Integer_Array);
    package T is new Common_Library.Growing_Arrays (Unbounded_String, Text_Array);
    package R is new Common_Library.Growing_Arrays (Long_Float, Real_Array);
    A : N.Vector := N.Create ([0 .. -1 => <>]);
    B : T.Vector := T.Create ([0 => To_Unbounded_String ("a")]);
    C : R.Vector := R.Create ([0 => 1.5]);
begin
    N.Push (A, 1);
    N.Push (A, N.Get (A, 0));
    for I in 1 .. 128 loop
        N.Push (A, N.Get (A, Long_Long_Integer (I)) + 1);
    end loop;
    A (0) := N.Get (A, 129);
    T.Push (B, T.Get (B, 0));
    R.Push (C, R.Get (C, 0) + 2.0);
    pragma Assert (N.Items (A) (0) = 129 and then N.Count (A) = 130);
    pragma Assert (T.Items (B) (1) = "a" and then R.Items (C) (1) = 3.5);
    Put_Line ("Integer, real and text vectors passed");
end Ada_Append;
