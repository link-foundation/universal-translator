{ Standard streams, UTF-8 text and byte files for Pascal. }
unit CommonLibrary;
{$mode objfpc}

interface

type
    TFileBytes = array of Int64;
    TFileLines = array of UTF8String;

function ProcessArguments(IncludeProgram: Boolean): TFileLines;
{$ifdef unix}
function IsFile(const Path: RawByteString): Boolean;
function IsDirectory(const Path: RawByteString): Boolean;
function IsSymlink(const Path: RawByteString): Boolean;
function ListDirectory(const Path: RawByteString): TFileLines;
function RealPath(const Path: RawByteString): UTF8String;
function FileSize(const Path: RawByteString): Int64;
procedure MakeDirectory(const Path: RawByteString);
procedure RemoveDirectory(const Path: RawByteString);
procedure RemoveFile(const Path: RawByteString);
procedure RenamePath(const Path, Destination: RawByteString);
function TryTruncateFile(const Path: RawByteString; Size: Int64): Boolean;
{$endif}

function ReadCharacter: UTF8String;
function ReadLine: UTF8String;
function ReadFile(const Path: RawByteString): UTF8String;
function ReadFileLines(const Path: RawByteString): TFileLines;
procedure WriteFile(const Path, Value: RawByteString);
procedure AppendFile(const Path, Value: RawByteString);
function ReadFileBytes(const Path: RawByteString): TFileBytes;
procedure WriteFileBytes(const Path: RawByteString; const Values: array of Int64);

procedure PrintLine(Text: AnsiString);
procedure WriteText(Text: AnsiString);
procedure WriteInteger(Integer: Int64);
procedure EndLine;

function MapCreate: Int64;
function StackCreate: Int64;
function QueueCreate: Int64;
function MapSize(Handle: Int64): Int64;
function StackSize(Handle: Int64): Int64;
function QueueSize(Handle: Int64): Int64;
function MapKeys(Handle: Int64): TFileLines;
function MapHas(Handle: Int64; const Key: UTF8String): Boolean;
procedure MapSet(Handle: Int64; const Key: UTF8String; Value: Int64);
procedure StackPush(Handle: Int64; Value: Int64);
procedure QueueEnqueue(Handle: Int64; Value: Int64);
function MapGet(Handle: Int64; const Key: UTF8String): Int64;
function StackPeek(Handle: Int64): Int64;
function StackPop(Handle: Int64): Int64;
function QueuePeek(Handle: Int64): Int64;
function QueueDequeue(Handle: Int64): Int64;
procedure MapSetText(Handle: Int64; const Key: UTF8String; Value: UTF8String);
procedure StackPushText(Handle: Int64; Value: UTF8String);
procedure QueueEnqueueText(Handle: Int64; Value: UTF8String);
function MapGetText(Handle: Int64; const Key: UTF8String): UTF8String;
function StackPeekText(Handle: Int64): UTF8String;
function StackPopText(Handle: Int64): UTF8String;
function QueuePeekText(Handle: Int64): UTF8String;
function QueueDequeueText(Handle: Int64): UTF8String;
procedure MapSetBoolean(Handle: Int64; const Key: UTF8String; Value: Boolean);
procedure StackPushBoolean(Handle: Int64; Value: Boolean);
procedure QueueEnqueueBoolean(Handle: Int64; Value: Boolean);
function MapGetBoolean(Handle: Int64; const Key: UTF8String): Boolean;
function StackPeekBoolean(Handle: Int64): Boolean;
function StackPopBoolean(Handle: Int64): Boolean;
function QueuePeekBoolean(Handle: Int64): Boolean;
function QueueDequeueBoolean(Handle: Int64): Boolean;
procedure MapSetReal(Handle: Int64; const Key: UTF8String; Value: Double);
procedure StackPushReal(Handle: Int64; Value: Double);
procedure QueueEnqueueReal(Handle: Int64; Value: Double);
function MapGetReal(Handle: Int64; const Key: UTF8String): Double;
function StackPeekReal(Handle: Int64): Double;
function StackPopReal(Handle: Int64): Double;
function QueuePeekReal(Handle: Int64): Double;
function QueueDequeueReal(Handle: Int64): Double;

type
    UtWorker = function: Int64;
    UtThreadHandle = Pointer;
    UtTcpListener = type LongInt;
    UtTcpStream = type LongInt;

function ThreadStart(Work: UtWorker): UtThreadHandle;
function ThreadJoin(Handle: UtThreadHandle): Int64;
function TcpListen(const Host: RawByteString; Port: Int64): UtTcpListener;
function TcpLocalPort(Listener: UtTcpListener): Int64;
function TcpConnect(const Host: RawByteString; Port: Int64): UtTcpStream;
function TcpAccept(Listener: UtTcpListener): UtTcpStream;
procedure TcpSend(Stream: UtTcpStream; const Message: RawByteString);
function TcpReceive(Stream: UtTcpStream; Count: Int64): RawByteString;
procedure TcpClose(Handle: LongInt);

implementation

uses {$ifdef unix}cthreads, BaseUnix,{$endif} Sockets, SysUtils, Classes;

{ Indices keep aliases stable across resizes. Dynamic arrays and strings
  are reclaimed by Pascal when the unit is finalized. }
type
    TEntry = record
        Key, TextValue: UTF8String;
        Number: Int64;
        Fraction: Double;
        Flag: Boolean;
    end;
    TItems = array of TEntry;

var
    Collections: array of TItems;

function MapCreate: Int64;
begin
    Result := Length(Collections);
    SetLength(Collections, Result + 1);
end;

function StackCreate: Int64;
begin
    Result := MapCreate();
end;

function QueueCreate: Int64;
begin
    Result := MapCreate();
end;

function MapSize(Handle: Int64): Int64;
begin
    Result := Length(Collections[Handle]);
end;

function StackSize(Handle: Int64): Int64;
begin
    Result := MapSize(Handle);
end;

function QueueSize(Handle: Int64): Int64;
begin
    Result := MapSize(Handle);
end;

function MapKeys(Handle: Int64): TFileLines;
var
    Index, Pos: SizeInt;
    Key: UTF8String;
begin
    Result := nil;
    SetLength(Result, Length(Collections[Handle]));
    for Index := 0 to High(Result) do
    begin
        Key := Collections[Handle][Index].Key;
        Pos := Index;
        while (Pos > 0) and (Result[Pos - 1] > Key) do
        begin
            Result[Pos] := Result[Pos - 1];
            Dec(Pos);
        end;
        Result[Pos] := Key;
    end;
end;

function FindItem(Handle: Int64; const Key: UTF8String): SizeInt;
var
    Index: SizeInt;
begin
    for Index := 0 to High(Collections[Handle]) do
        if Collections[Handle][Index].Key = Key then Exit(Index);
    Result := -1;
end;

function MapHas(Handle: Int64; const Key: UTF8String): Boolean;
begin
    Result := FindItem(Handle, Key) >= 0;
end;

function ReadItem(Handle: Int64; const Key: UTF8String): TEntry;
var
    Index: SizeInt;
begin
    Index := FindItem(Handle, Key);
    if Index < 0 then Halt(1);
    Result := Collections[Handle][Index];
end;

function AppendSlot(Handle: Int64): SizeInt;
begin
    Result := Length(Collections[Handle]);
    SetLength(Collections[Handle], Result + 1);
end;

function MapSlot(Handle: Int64; const Key: UTF8String): SizeInt;
begin
    Result := FindItem(Handle, Key);
    if Result < 0 then
    begin
        Result := AppendSlot(Handle);
        Collections[Handle][Result].Key := Key;
    end;
end;

function TakeItem(Handle: Int64; Last, Remove: Boolean): TEntry;
var
    Index, Count: SizeInt;
begin
    Count := Length(Collections[Handle]);
    if Count = 0 then Halt(1);
    if Last then Result := Collections[Handle][Count - 1]
    else Result := Collections[Handle][0];
    if Remove then
    begin
        if not Last then
            for Index := 1 to Count - 1 do
                Collections[Handle][Index - 1] := Collections[Handle][Index];
        SetLength(Collections[Handle], Count - 1);
    end;
end;

procedure MapSet(Handle: Int64; const Key: UTF8String; Value: Int64);
var
    Slot: SizeInt;
begin
    Slot := MapSlot(Handle, Key);
    Collections[Handle][Slot].Number := Value;
end;

procedure StackPush(Handle: Int64; Value: Int64);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Number := Value;
end;

procedure QueueEnqueue(Handle: Int64; Value: Int64);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Number := Value;
end;

function MapGet(Handle: Int64; const Key: UTF8String): Int64;
begin
    Result := ReadItem(Handle, Key).Number;
end;

function StackPeek(Handle: Int64): Int64;
begin
    Result := TakeItem(Handle, True, False).Number;
end;

function StackPop(Handle: Int64): Int64;
begin
    Result := TakeItem(Handle, True, True).Number;
end;

function QueuePeek(Handle: Int64): Int64;
begin
    Result := TakeItem(Handle, False, False).Number;
end;

function QueueDequeue(Handle: Int64): Int64;
begin
    Result := TakeItem(Handle, False, True).Number;
end;

procedure MapSetText(Handle: Int64; const Key: UTF8String; Value: UTF8String);
var
    Slot: SizeInt;
begin
    Slot := MapSlot(Handle, Key);
    Collections[Handle][Slot].TextValue := Value;
end;

procedure StackPushText(Handle: Int64; Value: UTF8String);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].TextValue := Value;
end;

procedure QueueEnqueueText(Handle: Int64; Value: UTF8String);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].TextValue := Value;
end;

function MapGetText(Handle: Int64; const Key: UTF8String): UTF8String;
begin
    Result := ReadItem(Handle, Key).TextValue;
end;

function StackPeekText(Handle: Int64): UTF8String;
begin
    Result := TakeItem(Handle, True, False).TextValue;
end;

function StackPopText(Handle: Int64): UTF8String;
begin
    Result := TakeItem(Handle, True, True).TextValue;
end;

function QueuePeekText(Handle: Int64): UTF8String;
begin
    Result := TakeItem(Handle, False, False).TextValue;
end;

function QueueDequeueText(Handle: Int64): UTF8String;
begin
    Result := TakeItem(Handle, False, True).TextValue;
end;

procedure MapSetBoolean(Handle: Int64; const Key: UTF8String; Value: Boolean);
var
    Slot: SizeInt;
begin
    Slot := MapSlot(Handle, Key);
    Collections[Handle][Slot].Flag := Value;
end;

procedure StackPushBoolean(Handle: Int64; Value: Boolean);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Flag := Value;
end;

procedure QueueEnqueueBoolean(Handle: Int64; Value: Boolean);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Flag := Value;
end;

function MapGetBoolean(Handle: Int64; const Key: UTF8String): Boolean;
begin
    Result := ReadItem(Handle, Key).Flag;
end;

function StackPeekBoolean(Handle: Int64): Boolean;
begin
    Result := TakeItem(Handle, True, False).Flag;
end;

function StackPopBoolean(Handle: Int64): Boolean;
begin
    Result := TakeItem(Handle, True, True).Flag;
end;

function QueuePeekBoolean(Handle: Int64): Boolean;
begin
    Result := TakeItem(Handle, False, False).Flag;
end;

function QueueDequeueBoolean(Handle: Int64): Boolean;
begin
    Result := TakeItem(Handle, False, True).Flag;
end;

procedure MapSetReal(Handle: Int64; const Key: UTF8String; Value: Double);
var
    Slot: SizeInt;
begin
    Slot := MapSlot(Handle, Key);
    Collections[Handle][Slot].Fraction := Value;
end;

procedure StackPushReal(Handle: Int64; Value: Double);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Fraction := Value;
end;

procedure QueueEnqueueReal(Handle: Int64; Value: Double);
var
    Slot: SizeInt;
begin
    Slot := AppendSlot(Handle);
    Collections[Handle][Slot].Fraction := Value;
end;

function MapGetReal(Handle: Int64; const Key: UTF8String): Double;
begin
    Result := ReadItem(Handle, Key).Fraction;
end;

function StackPeekReal(Handle: Int64): Double;
begin
    Result := TakeItem(Handle, True, False).Fraction;
end;

function StackPopReal(Handle: Int64): Double;
begin
    Result := TakeItem(Handle, True, True).Fraction;
end;

function QueuePeekReal(Handle: Int64): Double;
begin
    Result := TakeItem(Handle, False, False).Fraction;
end;

function QueueDequeueReal(Handle: Int64): Double;
begin
    Result := TakeItem(Handle, False, True).Fraction;
end;

function ProcessArguments(IncludeProgram: Boolean): TFileLines;
var
    First, Index: SizeInt;
begin
    First := Ord(not IncludeProgram);
    Result := nil;
    SetLength(Result, ArgC - First);
    for Index := First to ArgC - 1 do Result[Index - First] := ArgV[Index];
end;

{$ifdef unix}
function IsFile(const Path: RawByteString): Boolean;
var
    Info: Stat;
begin
    Result := (fpStat(Path, Info) = 0) and fpS_ISREG(Info.st_mode);
end;

function IsDirectory(const Path: RawByteString): Boolean;
var
    Info: Stat;
begin
    Result := (fpStat(Path, Info) = 0) and fpS_ISDIR(Info.st_mode);
end;

function IsSymlink(const Path: RawByteString): Boolean;
var
    Info: Stat;
begin
    Result := (fpLStat(Path, Info) = 0) and fpS_ISLNK(Info.st_mode);
end;

{ UTF-8 byte order is scalar order. Do not fold case or apply locale rules. }
function CompareNames(Names: TStringList; A, B: Integer): Integer;
begin
    Result := CompareStr(Names[A], Names[B]);
end;

function ListDirectory(const Path: RawByteString): TFileLines;
var
    Directory: PDir;
    Entry: PDirent;
    Names: TStringList;
    Item: UTF8String;
    Index: SizeInt;
begin
    Result := nil;
    Names := TStringList.Create;
    try
        Directory := fpOpenDir(Path);
        if Directory = nil then Halt(1);
        try
            repeat
                Entry := fpReadDir(Directory^);
                if Entry = nil then Break;
                Item := PAnsiChar(@Entry^.d_name[0]);
                if (Item <> '.') and (Item <> '..') then Names.Add(Item);
            until False;
        finally
            fpCloseDir(Directory^);
        end;
        Names.CustomSort(@CompareNames);
        SetLength(Result, Names.Count);
        for Index := 0 to Names.Count - 1 do Result[Index] := Names[Index];
    finally
        Names.Free;
    end;
end;

function ResolvePath(Path, Buffer: PAnsiChar): PAnsiChar; cdecl; external 'c' name 'realpath';
procedure FreePath(Buffer: Pointer); cdecl; external 'c' name 'free';

function RealPath(const Path: RawByteString): UTF8String;
var
    Buffer: PAnsiChar;
begin
    Buffer := ResolvePath(PAnsiChar(Path), nil);
    if Buffer = nil then Halt(1);
    try
        Result := Buffer;
    finally
        FreePath(Buffer);
    end;
end;

function FileSize(const Path: RawByteString): Int64;
var
    Info: Stat;
begin
    if fpStat(Path, Info) <> 0 then Halt(1);
    Result := Info.st_size;
end;

procedure MakeDirectory(const Path: RawByteString);
begin
    if not CreateDir(Path) and not IsDirectory(Path) then Halt(1);
end;

procedure RemoveDirectory(const Path: RawByteString);
begin
    if not RemoveDir(Path) then Halt(1);
end;

procedure RemoveFile(const Path: RawByteString);
begin
    if fpUnlink(Path) <> 0 then Halt(1);
end;

procedure RenamePath(const Path, Destination: RawByteString);
begin
    if not RenameFile(Path, Destination) then Halt(1);
end;

function TryTruncateFile(const Path: RawByteString; Size: Int64): Boolean;
var
    Descriptor: LongInt;
    Info: Stat;
begin
    Result := False;
    if (Size < 0) or not IsFile(Path) then Exit;
    Descriptor := fpOpen(Path, O_WRONLY or O_NONBLOCK);
    if Descriptor < 0 then Exit;
    try
        Result := (fpFStat(Descriptor, Info) = 0) and fpS_ISREG(Info.st_mode)
            and (Size < Info.st_size) and (fpFtruncate(Descriptor, Size) = 0);
    finally
        fpClose(Descriptor);
    end;
end;
{$endif}

{ Use the same descriptor for characters and lines, without reading ahead. }
function ReadCharacter: UTF8String;
var
    Octet: Byte;
    Count, Width, Index: SizeInt;
begin
    ReadCharacter := '';
    Count := FileRead(StdInputHandle, Octet, 1);
    if Count < 0 then Halt(1);
    if Count = 0 then Exit;
    case Octet of
        $00..$7F: Width := 1;
        $C2..$DF: Width := 2;
        $E0..$EF: Width := 3;
        $F0..$F4: Width := 4;
        else Halt(1);
    end;
    SetLength(ReadCharacter, Width);
    ReadCharacter[1] := AnsiChar(Octet);
    for Index := 2 to Width do
    begin
        if FileRead(StdInputHandle, Octet, 1) <> 1 then Halt(1);
        if (Octet and $C0) <> $80 then Halt(1);
        ReadCharacter[Index] := AnsiChar(Octet);
    end;
end;

function ReadLine: UTF8String;
var
    Octet: Byte;
    Used, Count: SizeInt;
begin
    ReadLine := '';
    Used := 0;
    repeat
        Count := FileRead(StdInputHandle, Octet, 1);
        if Count < 0 then Halt(1);
        if Count = 0 then Break;
        if Octet = 10 then
        begin
            if (Used > 0) and (ReadLine[Used] = #13) then Dec(Used);
            Break;
        end;
        if Used = Length(ReadLine) then SetLength(ReadLine, Used * 2 + 128);
        Inc(Used);
        ReadLine[Used] := AnsiChar(Octet);
    until False;
    SetLength(ReadLine, Used);
end;

{ Read and write raw bytes. Text file routines may translate newlines
  or consume a leading byte order mark. }
function ReadFile(const Path: RawByteString): UTF8String;
var
    Stream: TFileStream;
begin
    Stream := TFileStream.Create(Path, fmOpenRead or fmShareDenyNone);
    try
        SetLength(Result, Stream.Size);
        if Length(Result) > 0 then Stream.ReadBuffer(Result[1], Length(Result));
    finally
        Stream.Free;
    end;
end;

function ReadFileLines(const Path: RawByteString): TFileLines;
var
    Data: UTF8String;
    First, Last, Index, Count: SizeInt;
begin
    Data := ReadFile(Path);
    Result := nil;
    Count := 0;
    First := 1;
    for Index := 1 to Length(Data) do
        if Data[Index] = #10 then
        begin
            Last := Index - 1;
            if (Last >= First) and (Data[Last] = #13) then Dec(Last);
            if Count = Length(Result) then SetLength(Result, Count * 2 + 8);
            Result[Count] := Copy(Data, First, Last - First + 1);
            Inc(Count);
            First := Index + 1;
        end;
    SetLength(Result, Count + Ord(First <= Length(Data)));
    if First <= Length(Data) then Result[Count] := Copy(Data, First);
end;

procedure SaveText(const Path, Value: RawByteString; Appending: Boolean);
var
    Stream: TFileStream;
begin
    if Appending and FileExists(Path) then
        Stream := TFileStream.Create(Path, fmOpenWrite or fmShareDenyWrite)
    else
        Stream := TFileStream.Create(Path, fmCreate);
    try
        if Appending then Stream.Position := Stream.Size;
        if Length(Value) > 0 then Stream.WriteBuffer(Value[1], Length(Value));
    finally
        Stream.Free;
    end;
end;

procedure WriteFile(const Path, Value: RawByteString);
begin
    SaveText(Path, Value, False);
end;

procedure AppendFile(const Path, Value: RawByteString);
begin
    SaveText(Path, Value, True);
end;

function ReadFileBytes(const Path: RawByteString): TFileBytes;
var
    Stream: file of Byte;
    Octet: Byte;
    Index: SizeInt;
begin
    ReadFileBytes := nil;
    Assign(Stream, Path);
    Reset(Stream);
    SetLength(ReadFileBytes, System.FileSize(Stream));
    for Index := 0 to High(ReadFileBytes) do
    begin
        Read(Stream, Octet);
        ReadFileBytes[Index] := Octet;
    end;
    Close(Stream);
end;

procedure WriteFileBytes(const Path: RawByteString; const Values: array of Int64);
var
    Stream: file of Byte;
    Index: SizeInt;
begin
    for Index := 0 to High(Values) do
        if (Values[Index] < 0) or (Values[Index] > 255) then Halt(1);
    Assign(Stream, Path);
    Rewrite(Stream);
    for Index := 0 to High(Values) do Write(Stream, Byte(Values[Index]));
    Close(Stream);
end;

procedure PrintLine(Text: AnsiString);
begin
    WriteLn(Text);
end;

procedure WriteText(Text: AnsiString);
begin
    Write(Text);
end;

procedure WriteInteger(Integer: Int64);
begin
    Write(Integer);
end;

procedure EndLine;
begin
    WriteLn;
end;


type
    TWorker = class(TThread)
        Work: UtWorker;
        Value: Int64;
        procedure Execute; override;
    end;

procedure TWorker.Execute;
begin
    Value := Work();
end;

function ThreadStart(Work: UtWorker): UtThreadHandle;
var Worker: TWorker;
begin
    Worker := TWorker.Create(True);
    Worker.Work := Work;
    Worker.Start;
    Result := Worker;
end;

function ThreadJoin(Handle: UtThreadHandle): Int64;
var Worker: TWorker;
begin
    Worker := TWorker(Handle);
    try
        Worker.WaitFor;
        if Worker.FatalException <> nil then raise Exception.Create('Worker failed');
        Result := Worker.Value;
    finally
        Worker.Free;
    end;
end;

function Checked(Value: Int64): LongInt;
begin
    if Value < 0 then raise Exception.Create('TCP operation failed');
    Result := Value;
end;

function OpenSocket(const Host: RawByteString; Port: Int64; Server: Boolean): LongInt;
var Address: TInetSockAddr;
begin
    if (Port < 0) or (Port > 65535) then raise Exception.Create('Invalid port');
    Address := Default(TInetSockAddr);
    Address.sin_family := AF_INET;
    Address.sin_port := htons(Port);
    Address.sin_addr := StrToNetAddr(Host);
    Result := Checked(fpSocket(AF_INET, SOCK_STREAM, 0));
    try
        if Server then begin
            Checked(fpBind(Result, @Address, SizeOf(Address)));
            Checked(fpListen(Result, 16));
        end else Checked(fpConnect(Result, @Address, SizeOf(Address)));
    except
        CloseSocket(Result);
        raise;
    end;
end;

function TcpListen(const Host: RawByteString; Port: Int64): UtTcpListener;
begin
    Result := OpenSocket(Host, Port, True);
end;

function TcpLocalPort(Listener: UtTcpListener): Int64;
var Address: TInetSockAddr; Size: TSockLen;
begin
    Size := SizeOf(Address);
    Checked(fpGetSockName(Listener, @Address, @Size));
    Result := ntohs(Address.sin_port);
end;

function TcpConnect(const Host: RawByteString; Port: Int64): UtTcpStream;
begin
    Result := OpenSocket(Host, Port, False);
end;

function TcpAccept(Listener: UtTcpListener): UtTcpStream;
begin
    Result := Checked(fpAccept(Listener, nil, nil));
end;

procedure TcpSend(Stream: UtTcpStream; const Message: RawByteString);
var Offset, N: Int64;
begin
    Offset := 0;
    while Offset < Length(Message) do begin
        N := fpSend(Stream, @Message[Offset + 1], Length(Message) - Offset, 0);
        if N <= 0 then raise Exception.Create('TCP send failed');
        Inc(Offset, N);
    end;
end;

function TcpReceive(Stream: UtTcpStream; Count: Int64): RawByteString;
var Offset, N: Int64;
begin
    if Count < 0 then raise Exception.Create('Invalid byte count');
    SetLength(Result, Count);
    Offset := 0;
    while Offset < Count do begin
        N := fpRecv(Stream, @Result[Offset + 1], Count - Offset, 0);
        if N <= 0 then raise Exception.Create('TCP receive failed');
        Inc(Offset, N);
    end;
end;

procedure TcpClose(Handle: LongInt);
begin
    Checked(CloseSocket(Handle));
end;
end.
