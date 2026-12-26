program Main;
uses CommonLibrary;

function Count: Int64;
begin
    Exit(6 * 7);
end;

function Double: Int64;
begin
    Exit(2 * 11);
end;

function StartCount: UtThreadHandle;
begin
    Exit(ThreadStart(@Count));
end;

function Collect(Worker: UtThreadHandle): Int64;
begin
    Exit(ThreadJoin(Worker));
end;

var
    First: UtThreadHandle;
    Second: UtThreadHandle;

begin
    First := StartCount();
    Second := ThreadStart(@Double);
    WriteLn(Collect(First));
    WriteLn(ThreadJoin(Second));
end.
