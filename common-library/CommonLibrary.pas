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

implementation

uses SysUtils, Classes{$ifdef unix}, BaseUnix{$endif};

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

end.
