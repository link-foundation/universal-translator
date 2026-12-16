with Ada.Streams.Stream_IO;
with Ada.Strings.Unbounded;
with Ada.Text_IO; use Ada.Text_IO;
with Interfaces.C;

package body Common_Library is
    package Long_IO is new Integer_IO (Long_Long_Integer);
    package Binary renames Ada.Streams.Stream_IO;
    use type Ada.Streams.Stream_Element_Offset;

    function Read_Line return String is
        use Ada.Strings.Unbounded;
        use type Interfaces.C.int;
        function Get_Byte return Interfaces.C.int
            with Import, Convention => C, External_Name => "getchar";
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
