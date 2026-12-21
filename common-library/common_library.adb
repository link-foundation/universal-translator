with Ada.Directories;
with Ada.Streams.Stream_IO;
with Ada.Text_IO; use Ada.Text_IO;
with GNAT.Directory_Operations;
with GNAT.OS_Lib;
with Interfaces.C;

package body Common_Library is
    package Long_IO is new Integer_IO (Long_Long_Integer);
    package Binary renames Ada.Streams.Stream_IO;
    use type Ada.Streams.Stream_Element_Offset;

    package body Growing_Arrays is
        function Create (Initial : Items_Array) return Vector is
        begin
            return Result : Vector do
                for Value of Initial loop
                    Result.Append (Value);
                end loop;
            end return;
        end Create;

        function Count (Values : Vector) return Long_Long_Integer is
          (Long_Long_Integer (Values.Length));

        function Items (Values : Vector) return Items_Array is
        begin
            return Result : Items_Array (0 .. Count (Values) - 1) do
                for I in Result'Range loop
                    Result (I) := Values.Element (I);
                end loop;
            end return;
        end Items;

        --  Copy the element before a push can reallocate its own vector.
        function Get (Values : Vector; Index : Position) return Item is
          (Values.Element (Index));

        procedure Push (Values : in out Vector; Value : Item) is
        begin
            Values.Append (Value);
        end Push;
    end Growing_Arrays;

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

    function Is_File (Path : String) return Boolean is
        (GNAT.OS_Lib.Is_Regular_File (Path));

    function Is_Directory (Path : String) return Boolean is
        (GNAT.OS_Lib.Is_Directory (Path));

    function Is_Symlink (Path : String) return Boolean is
        (GNAT.OS_Lib.Is_Symbolic_Link (Path));

    function List_Directory (Path : String) return Text_Array is
        use Ada.Strings.Unbounded;
        package Dir renames GNAT.Directory_Operations;
        package Names is new Ada.Containers.Vectors
            (Natural, Unbounded_String);
        package Ordering is new Names.Generic_Sorting;
        Entries : Names.Vector;
        Handle : Dir.Dir_Type;
        Buffer : String (1 .. 4096);
        Last : Natural;
    begin
        --  Read names directly, including dangling links. Lexicographic
        --  byte order on valid UTF-8 is code point order.
        Dir.Open (Handle, Path);
        loop
            Dir.Read (Handle, Buffer, Last);
            exit when Last = 0;
            if Last = Buffer'Last then
                raise Name_Error;
            end if;
            if Buffer (1 .. Last) not in "." | ".." then
                Entries.Append (To_Unbounded_String (Buffer (1 .. Last)));
            end if;
        end loop;
        Dir.Close (Handle);
        Ordering.Sort (Entries);
        return Result : Text_Array (0 .. Long_Long_Integer (Entries.Last_Index)) do
            for I in Result'Range loop
                Result (I) := Entries.Element (Natural (I));
            end loop;
        end return;
    exception
        when others =>
            if Dir.Is_Open (Handle) then
                Dir.Close (Handle);
            end if;
            raise;
    end List_Directory;

    function Real_Path (Path : String) return String is
        (GNAT.OS_Lib.Normalize_Pathname (Path, Resolve_Links => True));

    function File_Size (Path : String) return Long_Long_Integer is
        (Long_Long_Integer (Ada.Directories.Size (Path)));

    procedure Make_Directory (Path : String) is
    begin
        if not Is_Directory (Path) then
            Ada.Directories.Create_Directory (Path);
        end if;
    end Make_Directory;

    procedure Remove_Directory (Path : String) is
    begin
        Ada.Directories.Delete_Directory (Path);
    end Remove_Directory;

    procedure Remove_File (Path : String) is
        Success : Boolean;
    begin
        GNAT.OS_Lib.Delete_File (Path, Success);
        if not Success then
            raise Use_Error;
        end if;
    end Remove_File;

    procedure Rename_Path (Path, Destination : String) is
    begin
        Ada.Directories.Rename (Path, Destination);
    end Rename_Path;

    function Try_Truncate_File
        (Path : String; Size : Long_Long_Integer) return Boolean
    is
        use type Interfaces.C.int;
        function Truncate (Name : Interfaces.C.char_array; Length : Interfaces.C.long)
            return Interfaces.C.int
            with Import, Convention => C, External_Name => "truncate";
    begin
        return Size >= 0 and then Is_File (Path) and then Size < File_Size (Path)
            and then Truncate (Interfaces.C.To_C (Path), Interfaces.C.long (Size)) = 0;
    exception
        when Name_Error | Use_Error | Device_Error | Constraint_Error =>
            return False;
    end Try_Truncate_File;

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
