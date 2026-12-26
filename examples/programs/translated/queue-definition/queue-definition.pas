program Main;
uses CommonLibrary;

var
    Queue: Int64;

begin
    Queue := QueueCreate();
    QueueEnqueue(Queue, 1);
    QueueEnqueue(Queue, 2);
    WriteLn(QueuePeek(Queue));
    WriteLn(QueueDequeue(Queue));
    WriteLn(QueueDequeue(Queue));
    WriteLn(QueueSize(Queue));
end.
