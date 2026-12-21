-- Compare texts in Unicode scalar order

with Ada.Text_IO; use Ada.Text_IO;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    -- Universal Translator Unicode scalar operation: ut_scalar_compare
    function ut_scalar_compare (Left, Right : String) return Long_Long_Integer is
    begin
        return (if Left < Right then -1 elsif Left > Right then 1 else 0);
    end ut_scalar_compare;

begin
    Put (ut_scalar_compare("😀", ""), 0); New_Line;
    Put (ut_scalar_compare("cat", "catalog"), 0); New_Line;
    Put (ut_scalar_compare("café", "café"), 0); New_Line;
    Put (ut_scalar_compare("é", "é"), 0); New_Line;
end Main;
