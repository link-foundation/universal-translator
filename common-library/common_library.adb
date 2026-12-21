with Ada.Streams.Stream_IO;
with Ada.Text_IO; use Ada.Text_IO;
with Interfaces.C;

package body Common_Library is
    package Long_IO is new Integer_IO (Long_Long_Integer);
    package Binary renames Ada.Streams.Stream_IO;
    use type Ada.Streams.Stream_Element_Offset;

    --  Share the same buffered descriptor when alternating character
    --  and line reads. A character is one complete UTF-8 sequence.
    function Get_Byte return Interfaces.C.int
        with Import, Convention => C, External_Name => "getchar";

    function Read_Character return String is
        use type Interfaces.C.int;
        Byte : Interfaces.C.int := Get_Byte;
        Width : constant Positive :=
            (if Byte < 128 then 1 elsif Byte < 224 then 2
             elsif Byte < 240 then 3 else 4);
    begin
        if Byte < 0 then
            return "";
        end if;
        return Result : String (1 .. Width) do
            Result (1) := Character'Val (Byte);
            for I in 2 .. Width loop
                Byte := Get_Byte;
                if Byte < 0 then
                    raise End_Error;
                end if;
                Result (I) := Character'Val (Byte);
            end loop;
        end return;
    end Read_Character;

    function Read_Line return String is
        use Ada.Strings.Unbounded;
        use type Interfaces.C.int;
        Result : Unbounded_String;
        Byte : Interfaces.C.int;
    begin
        loop
            Byte := Get_Byte;
            exit when Byte < 0 or else Byte = 10;
            Append (Result, Character'Val (Byte));
        end loop;
        if Byte = 10 and then Length (Result) > 0
          and then Element (Result, Length (Result)) = ASCII.CR
        then
            Delete (Result, Length (Result), Length (Result));
        end if;
        return To_String (Result);
    end Read_Line;

    --  Stream attributes preserve the exact bytes, including embedded
    --  zeroes, a byte order mark and an unterminated final line.
    function Read_File (Path : String) return String is
        File : Binary.File_Type;
    begin
        Binary.Open (File, Binary.In_File, Path);
        return Result : String (1 .. Natural (Binary.Size (File))) do
            String'Read (Binary.Stream (File), Result);
            Binary.Close (File);
        end return;
    end Read_File;

    function Read_File_Lines (Path : String) return Text_Array is
        use Ada.Strings.Unbounded;
        Data : constant String := Read_File (Path);
        Start : Positive := Data'First;
        Count, Position : Long_Long_Integer := 0;
    begin
        for C of Data loop
            if C = ASCII.LF then
                Count := Count + 1;
            end if;
        end loop;
        if Data'Length > 0 and then Data (Data'Last) /= ASCII.LF then
            Count := Count + 1;
        end if;
        return Lines : Text_Array (0 .. Count - 1) do
            for I in Data'Range loop
                if Data (I) = ASCII.LF then
                    declare
                        Last : constant Natural :=
                            (if I > Start and then Data (I - 1) = ASCII.CR
                             then I - 2 else I - 1);
                    begin
                        Lines (Position) := To_Unbounded_String (Data (Start .. Last));
                    end;
                    Position := Position + 1;
                    Start := I + 1;
                end if;
            end loop;
            if Start <= Data'Last then
                Lines (Position) := To_Unbounded_String (Data (Start .. Data'Last));
            end if;
        end return;
    end Read_File_Lines;

    procedure Write_File (Path, Contents : String) is
        File : Binary.File_Type;
    begin
        Binary.Create (File, Binary.Out_File, Path);
        String'Write (Binary.Stream (File), Contents);
        Binary.Close (File);
    end Write_File;

    procedure Append_File (Path, Contents : String) is
        File : Binary.File_Type;
    begin
        begin
            Binary.Open (File, Binary.Append_File, Path);
        exception
            when Name_Error =>
                Binary.Create (File, Binary.Append_File, Path);
        end;
        String'Write (Binary.Stream (File), Contents);
        Binary.Close (File);
    end Append_File;

    function Read_File_Bytes (Path : String) return Integer_Array is
        File : Binary.File_Type;
        Data : Ada.Streams.Stream_Element_Array (1 .. 4096);
        Last : Ada.Streams.Stream_Element_Offset;
        Position : Long_Long_Integer := 0;
    begin
        Binary.Open (File, Binary.In_File, Path);
        return Result : Integer_Array (0 .. Long_Long_Integer (Binary.Size (File)) - 1) do
            while Position < Result'Length loop
                Binary.Read (File, Data, Last);
                if Last < Data'First then
                    raise End_Error;
                end if;
                for I in Data'First .. Last loop
                    Result (Position) := Long_Long_Integer (Data (I));
                    Position := Position + 1;
                end loop;
            end loop;
            Binary.Close (File);
        end return;
    end Read_File_Bytes;

    procedure Write_File_Bytes (Path : String; Values : Integer_Array) is
        File : Binary.File_Type;
        Data : Ada.Streams.Stream_Element_Array (1 .. 4096);
        Used : Ada.Streams.Stream_Element_Offset := 0;
    begin
        for Value of Values loop
            if Value not in 0 .. 255 then
                raise Constraint_Error;
            end if;
        end loop;
        Binary.Create (File, Binary.Out_File, Path);
        for Value of Values loop
            Used := Used + 1;
            Data (Used) := Ada.Streams.Stream_Element (Value);
            if Used = Data'Length then
                Binary.Write (File, Data);
                Used := 0;
            end if;
        end loop;
        if Used > 0 then
            Binary.Write (File, Data (1 .. Used));
        end if;
        Binary.Close (File);
    end Write_File_Bytes;

    procedure Print_Line (Text : String) is
    begin
        Put_Line (Text);
    end Print_Line;

    procedure Write_Text (Text : String) is
    begin
        Put (Text);
    end Write_Text;

    procedure Write_Integer (Number : Long_Long_Integer) is
    begin
        Long_IO.Put (Number, 0);
    end Write_Integer;

    procedure End_Line is
    begin
        New_Line;
    end End_Line;
end Common_Library;
