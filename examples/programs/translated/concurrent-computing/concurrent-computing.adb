with Ada.Text_IO; use Ada.Text_IO;
with Common_Library; use Common_Library;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    function Count return Long_Long_Integer is
    begin
        return 6 * 7;
    end Count;

    function Double return Long_Long_Integer is
    begin
        return 2 * 11;
    end Double;

    function Start_Count return UtThreadHandle is
    begin
        return Thread_Start(Count'Access);
    end Start_Count;

    function Collect (Worker : UtThreadHandle) return Long_Long_Integer is
    begin
        return Thread_Join(Worker);
    end Collect;

    First : UtThreadHandle;
    Second : UtThreadHandle;

begin
    First := Start_Count;
    Second := Thread_Start(Double'Access);
    Put (Collect (First), 0); New_Line;
    Put (Thread_Join(Second), 0); New_Line;
end Main;
