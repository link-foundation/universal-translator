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

    --  Handle indices remain valid as new receivers are appended.
    use Ada.Strings.Unbounded;
    type Scalar is record
        Key, Text : Unbounded_String;
        Number : Long_Long_Integer := 0;
        Fraction : Long_Float := 0.0;
        Flag : Boolean := False;
    end record;
    package Row is new Ada.Containers.Vectors (Natural, Scalar);
    package Store is new Ada.Containers.Vectors (Natural, Row.Vector, Row."=");
    Collections : Store.Vector;

    function Map_Create return Long_Long_Integer is
    begin
        Collections.Append (Row.Empty_Vector);
        return Long_Long_Integer (Collections.Last_Index);
    end Map_Create;

    function Stack_Create return Long_Long_Integer is (Map_Create);
    function Queue_Create return Long_Long_Integer is (Map_Create);

    function Map_Size (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Long_Long_Integer (Collections (Natural (Handle)).Length));
    function Stack_Size (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Map_Size (Handle));
    function Queue_Size (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Map_Size (Handle));

    function Find_Key (Handle : Long_Long_Integer; Key : String) return Integer is
        Items : Row.Vector renames Collections (Natural (Handle));
    begin
        for I in Items.First_Index .. Items.Last_Index loop
            if Items.Element (I).Key = Key then
                return I;
            end if;
        end loop;
        return -1;
    end Find_Key;

    function Map_Has (Handle : Long_Long_Integer; Key : String) return Boolean is
        (Find_Key (Handle, Key) >= 0);

    function Map_Keys (Handle : Long_Long_Integer) return Text_Array is
        package Names is new Ada.Containers.Vectors (Natural, Unbounded_String);
        package Ordering is new Names.Generic_Sorting;
        Keys : Names.Vector;
        Items : Row.Vector renames Collections (Natural (Handle));
    begin
        for Item of Items loop
            Keys.Append (Item.Key);
        end loop;
        Ordering.Sort (Keys);
        return Result : Text_Array (0 .. Long_Long_Integer (Keys.Last_Index)) do
            for I in Result'Range loop
                Result (I) := Keys.Element (Natural (I));
            end loop;
        end return;
    end Map_Keys;

    procedure Store_Item (Handle : Long_Long_Integer; Key : String; Value : Scalar) is
        Index : constant Integer := Find_Key (Handle, Key);
        Items : Row.Vector renames Collections (Natural (Handle));
        Item : Scalar := Value;
    begin
        Item.Key := To_Unbounded_String (Key);
        if Index < 0 then
            Items.Append (Item);
        else
            Items.Replace_Element (Index, Item);
        end if;
    end Store_Item;

    function Read_Item (Handle : Long_Long_Integer; Key : String) return Scalar is
        Index : constant Integer := Find_Key (Handle, Key);
    begin
        if Index < 0 then
            raise Constraint_Error with "missing map key";
        end if;
        return Collections (Natural (Handle)).Element (Index);
    end Read_Item;

    function Take_Item (Handle : Long_Long_Integer; Last, Remove : Boolean) return Scalar is
        Items : Row.Vector renames Collections (Natural (Handle));
        Index : constant Natural := (if Last then Items.Last_Index else Items.First_Index);
        Value : constant Scalar := Items.Element (Index);
    begin
        if Remove then
            Items.Delete (Index);
        end if;
        return Value;
    end Take_Item;

    procedure Ut_Object_Discard (Value : Long_Long_Integer) is
        pragma Unreferenced (Value);
    begin
        null;
    end Ut_Object_Discard;

    procedure Map_Set (Handle : Long_Long_Integer; Key : String; Value : Long_Long_Integer) is
    begin
        Store_Item (Handle, Key, Scalar'(Number => Value, others => <>));
    end Map_Set;

    procedure Queue_Enqueue (Handle : Long_Long_Integer; Value : Long_Long_Integer) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Number => Value, others => <>));
    end Queue_Enqueue;

    procedure Stack_Push (Handle : Long_Long_Integer; Value : Long_Long_Integer) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Number => Value, others => <>));
    end Stack_Push;

    function Map_Get (Handle : Long_Long_Integer; Key : String) return Long_Long_Integer is
        (Read_Item (Handle, Key).Number);

    function Stack_Peek (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Take_Item (Handle, True, False).Number);

    function Stack_Pop (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Take_Item (Handle, True, True).Number);

    function Queue_Peek (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Take_Item (Handle, False, False).Number);

    function Queue_Dequeue (Handle : Long_Long_Integer) return Long_Long_Integer is
        (Take_Item (Handle, False, True).Number);

    procedure Map_Set_Text (Handle : Long_Long_Integer; Key : String; Value : String) is
    begin
        Store_Item (Handle, Key, Scalar'(Text => To_Unbounded_String (Value), others => <>));
    end Map_Set_Text;

    procedure Queue_Enqueue_Text (Handle : Long_Long_Integer; Value : String) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Text => To_Unbounded_String (Value), others => <>));
    end Queue_Enqueue_Text;

    procedure Stack_Push_Text (Handle : Long_Long_Integer; Value : String) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Text => To_Unbounded_String (Value), others => <>));
    end Stack_Push_Text;

    function Map_Get_Text (Handle : Long_Long_Integer; Key : String) return String is
        (To_String (Read_Item (Handle, Key).Text));

    function Stack_Peek_Text (Handle : Long_Long_Integer) return String is
        (To_String (Take_Item (Handle, True, False).Text));

    function Stack_Pop_Text (Handle : Long_Long_Integer) return String is
        (To_String (Take_Item (Handle, True, True).Text));

    function Queue_Peek_Text (Handle : Long_Long_Integer) return String is
        (To_String (Take_Item (Handle, False, False).Text));

    function Queue_Dequeue_Text (Handle : Long_Long_Integer) return String is
        (To_String (Take_Item (Handle, False, True).Text));

    procedure Map_Set_Boolean (Handle : Long_Long_Integer; Key : String; Value : Boolean) is
    begin
        Store_Item (Handle, Key, Scalar'(Flag => Value, others => <>));
    end Map_Set_Boolean;

    procedure Queue_Enqueue_Boolean (Handle : Long_Long_Integer; Value : Boolean) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Flag => Value, others => <>));
    end Queue_Enqueue_Boolean;

    procedure Stack_Push_Boolean (Handle : Long_Long_Integer; Value : Boolean) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Flag => Value, others => <>));
    end Stack_Push_Boolean;

    function Map_Get_Boolean (Handle : Long_Long_Integer; Key : String) return Boolean is
        (Read_Item (Handle, Key).Flag);

    function Stack_Peek_Boolean (Handle : Long_Long_Integer) return Boolean is
        (Take_Item (Handle, True, False).Flag);

    function Stack_Pop_Boolean (Handle : Long_Long_Integer) return Boolean is
        (Take_Item (Handle, True, True).Flag);

    function Queue_Peek_Boolean (Handle : Long_Long_Integer) return Boolean is
        (Take_Item (Handle, False, False).Flag);

    function Queue_Dequeue_Boolean (Handle : Long_Long_Integer) return Boolean is
        (Take_Item (Handle, False, True).Flag);

    procedure Map_Set_Real (Handle : Long_Long_Integer; Key : String; Value : Long_Float) is
    begin
        Store_Item (Handle, Key, Scalar'(Fraction => Value, others => <>));
    end Map_Set_Real;

    procedure Queue_Enqueue_Real (Handle : Long_Long_Integer; Value : Long_Float) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Fraction => Value, others => <>));
    end Queue_Enqueue_Real;

    procedure Stack_Push_Real (Handle : Long_Long_Integer; Value : Long_Float) is
    begin
        Collections (Natural (Handle)).Append (Scalar'(Fraction => Value, others => <>));
    end Stack_Push_Real;

    function Map_Get_Real (Handle : Long_Long_Integer; Key : String) return Long_Float is
        (Read_Item (Handle, Key).Fraction);

    function Stack_Peek_Real (Handle : Long_Long_Integer) return Long_Float is
        (Take_Item (Handle, True, False).Fraction);

    function Stack_Pop_Real (Handle : Long_Long_Integer) return Long_Float is
        (Take_Item (Handle, True, True).Fraction);

    function Queue_Peek_Real (Handle : Long_Long_Integer) return Long_Float is
        (Take_Item (Handle, False, False).Fraction);

    function Queue_Dequeue_Real (Handle : Long_Long_Integer) return Long_Float is
        (Take_Item (Handle, False, True).Fraction);

    task body Worker is
        Result : constant Long_Long_Integer := Work.all;
    begin
        select
            accept Join (Value : out Long_Long_Integer) do
                Value := Result;
            end Join;
        or
            terminate;
        end select;
    end Worker;

    function Thread_Start (Work : not null access function return Long_Long_Integer) return UtThreadHandle is
        function Compute return Long_Long_Integer renames Work.all;
    begin
        return new Worker (Compute'Unrestricted_Access);
    end Thread_Start;

    function Thread_Join (Handle : UtThreadHandle) return Long_Long_Integer is
    begin
        return Result : Long_Long_Integer do
            Handle.Join (Result);
        end return;
    end Thread_Join;

    package Net renames GNAT.Sockets;
    function Tcp_Listen (Host : String; Port : Long_Long_Integer) return UtTcpListener is
    begin
        return Listener : UtTcpListener do
            Net.Create_Socket (Listener.Socket);
            Net.Bind_Socket (Listener.Socket, Net.Network_Socket_Address (Net.Inet_Addr (Host), Net.Port_Type (Port)));
            Net.Listen_Socket (Listener.Socket);
        end return;
    end Tcp_Listen;

    function Tcp_Local_Port (Listener : UtTcpListener) return Long_Long_Integer is
        (Long_Long_Integer (Net.Get_Socket_Name (Listener.Socket).Port));

    function Tcp_Connect (Host : String; Port : Long_Long_Integer) return UtTcpStream is
    begin
        return Client : UtTcpStream do
            Net.Create_Socket (Client.Socket);
            Net.Connect_Socket (Client.Socket, Net.Network_Socket_Address (Net.Inet_Addr (Host), Net.Port_Type (Port)));
        end return;
    end Tcp_Connect;

    function Tcp_Accept (Listener : UtTcpListener) return UtTcpStream is
        Address : Net.Sock_Addr_Type;
    begin
        return Client : UtTcpStream do
            Net.Accept_Socket (Listener.Socket, Client.Socket, Address);
        end return;
    end Tcp_Accept;

    procedure Tcp_Send (Stream : UtTcpStream; Message : String) is
    begin
        String'Write (Net.Stream (Stream.Socket), Message);
    end Tcp_Send;

    function Tcp_Receive (Stream : UtTcpStream; Count : Long_Long_Integer) return String is
    begin
        return Result : String (1 .. Natural (Count)) do
            String'Read (Net.Stream (Stream.Socket), Result);
        end return;
    end Tcp_Receive;

    procedure Tcp_Close (Stream : UtTcpStream) is
    begin
        Net.Close_Socket (Stream.Socket);
    end Tcp_Close;
    procedure Tcp_Close (Listener : UtTcpListener) is
    begin
        Net.Close_Socket (Listener.Socket);
    end Tcp_Close;
end Common_Library;
