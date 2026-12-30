with GNAT.Sockets;
--  Standard streams, UTF-8 text and binary files for Ada.
with Ada.Containers.Vectors;
with Ada.Strings.Unbounded;
package Common_Library is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    type Text_Array is array (Long_Long_Integer range <>) of Ada.Strings.Unbounded.Unbounded_String;
    --  Only instantiate storage for element types that grow in this program.
    --  Ordinary parameters and results keep the existing array representation.
    generic
        type Item is private;
        type Items_Array is array (Long_Long_Integer range <>) of Item;
        with function "=" (Left, Right : Item) return Boolean is <>;
    package Growing_Arrays is
        subtype Position is Long_Long_Integer range 0 .. Long_Long_Integer (Ada.Containers.Count_Type'Last) - 1;
        package Storage is new Ada.Containers.Vectors (Position, Item);
        subtype Vector is Storage.Vector;
        function Create (Initial : Items_Array) return Vector;
        function Items (Values : Vector) return Items_Array;
        function Count (Values : Vector) return Long_Long_Integer;
        function Get (Values : Vector; Index : Position) return Item;
        procedure Push (Values : in out Vector; Value : Item);
    end Growing_Arrays;

    function Read_Character return String;
    function Read_Line return String;
    function Read_File (Path : String) return String;
    function Read_File_Lines (Path : String) return Text_Array;
    procedure Write_File (Path, Contents : String);
    procedure Append_File (Path, Contents : String);
    function Is_File (Path : String) return Boolean;
    function Is_Directory (Path : String) return Boolean;
    function Is_Symlink (Path : String) return Boolean;
    function List_Directory (Path : String) return Text_Array;
    function Real_Path (Path : String) return String;
    function File_Size (Path : String) return Long_Long_Integer;
    procedure Make_Directory (Path : String);
    procedure Remove_Directory (Path : String);
    procedure Remove_File (Path : String);
    procedure Rename_Path (Path, Destination : String);
    function Try_Truncate_File
        (Path : String; Size : Long_Long_Integer) return Boolean;
    function Read_File_Bytes (Path : String) return Integer_Array;
    procedure Write_File_Bytes (Path : String; Values : Integer_Array);
    procedure Print_Line (Text : String);
    procedure Write_Text (Text : String);
    procedure Write_Integer (Number : Long_Long_Integer);
    procedure End_Line;

    function Map_Create return Long_Long_Integer;
    function Stack_Create return Long_Long_Integer;
    function Queue_Create return Long_Long_Integer;
    function Map_Size (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Stack_Size (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Queue_Size (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Map_Has (Handle : Long_Long_Integer; Key : String) return Boolean;
    function Map_Keys (Handle : Long_Long_Integer) return Text_Array;
    procedure Ut_Object_Discard (Value : Long_Long_Integer);
    procedure Map_Set (Handle : Long_Long_Integer; Key : String; Value : Long_Long_Integer);
    procedure Queue_Enqueue (Handle : Long_Long_Integer; Value : Long_Long_Integer);
    procedure Stack_Push (Handle : Long_Long_Integer; Value : Long_Long_Integer);
    function Map_Get (Handle : Long_Long_Integer; Key : String) return Long_Long_Integer;
    function Stack_Peek (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Stack_Pop (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Queue_Peek (Handle : Long_Long_Integer) return Long_Long_Integer;
    function Queue_Dequeue (Handle : Long_Long_Integer) return Long_Long_Integer;
    procedure Map_Set_Text (Handle : Long_Long_Integer; Key : String; Value : String);
    procedure Queue_Enqueue_Text (Handle : Long_Long_Integer; Value : String);
    procedure Stack_Push_Text (Handle : Long_Long_Integer; Value : String);
    function Map_Get_Text (Handle : Long_Long_Integer; Key : String) return String;
    function Stack_Peek_Text (Handle : Long_Long_Integer) return String;
    function Stack_Pop_Text (Handle : Long_Long_Integer) return String;
    function Queue_Peek_Text (Handle : Long_Long_Integer) return String;
    function Queue_Dequeue_Text (Handle : Long_Long_Integer) return String;
    procedure Map_Set_Boolean (Handle : Long_Long_Integer; Key : String; Value : Boolean);
    procedure Queue_Enqueue_Boolean (Handle : Long_Long_Integer; Value : Boolean);
    procedure Stack_Push_Boolean (Handle : Long_Long_Integer; Value : Boolean);
    function Map_Get_Boolean (Handle : Long_Long_Integer; Key : String) return Boolean;
    function Stack_Peek_Boolean (Handle : Long_Long_Integer) return Boolean;
    function Stack_Pop_Boolean (Handle : Long_Long_Integer) return Boolean;
    function Queue_Peek_Boolean (Handle : Long_Long_Integer) return Boolean;
    function Queue_Dequeue_Boolean (Handle : Long_Long_Integer) return Boolean;
    procedure Map_Set_Real (Handle : Long_Long_Integer; Key : String; Value : Long_Float);
    procedure Queue_Enqueue_Real (Handle : Long_Long_Integer; Value : Long_Float);
    procedure Stack_Push_Real (Handle : Long_Long_Integer; Value : Long_Float);
    function Map_Get_Real (Handle : Long_Long_Integer; Key : String) return Long_Float;
    function Stack_Peek_Real (Handle : Long_Long_Integer) return Long_Float;
    function Stack_Pop_Real (Handle : Long_Long_Integer) return Long_Float;
    function Queue_Peek_Real (Handle : Long_Long_Integer) return Long_Float;
    function Queue_Dequeue_Real (Handle : Long_Long_Integer) return Long_Float;

    type UtThreadHandle is private;
    function Thread_Start (Work : not null access function return Long_Long_Integer) return UtThreadHandle;
    function Thread_Join (Handle : UtThreadHandle) return Long_Long_Integer;

    type UtTcpListener is private;
    type UtTcpStream is private;
    function Tcp_Listen (Host : String; Port : Long_Long_Integer) return UtTcpListener;
    function Tcp_Local_Port (Listener : UtTcpListener) return Long_Long_Integer;
    function Tcp_Connect (Host : String; Port : Long_Long_Integer) return UtTcpStream;
    function Tcp_Accept (Listener : UtTcpListener) return UtTcpStream;
    procedure Tcp_Send (Stream : UtTcpStream; Message : String);
    function Tcp_Receive (Stream : UtTcpStream; Count : Long_Long_Integer) return String;
    procedure Tcp_Close (Stream : UtTcpStream);
    procedure Tcp_Close (Listener : UtTcpListener);
private
    task type Worker (Work : not null access function return Long_Long_Integer) is
        entry Join (Value : out Long_Long_Integer);
    end Worker;
    type UtThreadHandle is access Worker;
    type UtTcpListener is record
        Socket : GNAT.Sockets.Socket_Type;
    end record;
    type UtTcpStream is record
        Socket : GNAT.Sockets.Socket_Type;
    end record;
end Common_Library;
