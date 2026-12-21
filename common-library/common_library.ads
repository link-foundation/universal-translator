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
end Common_Library;
