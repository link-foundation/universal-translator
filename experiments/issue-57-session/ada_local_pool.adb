--  Compile with gnatmake -gnat2022 -gnatwa -gnatwe and run under
--  ulimit -s 8192 and ulimit -d 262144. The twelfth call requires
--  reclamation. Remove the pool and its storage clause to compare.
with System.Pool_Local;
with Ada.Text_IO; use Ada.Text_IO;
procedure Ada_Local_Pool is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    procedure Demo (N : Long_Long_Integer) is
    begin
        declare
            Ut_Pool : System.Pool_Local.Unbounded_Reclaim_Pool;
            type Ut_Factors_Access is access Integer_Array;
            for Ut_Factors_Access'Storage_Pool use Ut_Pool;
            Factors : Integer_Array renames Ut_Factors_Access'(new Integer_Array'[0 .. N - 1 => 0]).all;
        begin
            for I in Factors'Range loop
                Factors (I) := I;
            end loop;
            Put_Line (Long_Long_Integer'Image (Factors (N - 1)));
        end;
    end Demo;
begin
    for K in 1 .. 12 loop
        Demo (3333335);
    end loop;
end Ada_Local_Pool;
