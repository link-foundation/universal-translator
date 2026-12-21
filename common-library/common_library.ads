--  Standard streams, UTF-8 text and binary files for Ada.
with Ada.Strings.Unbounded;
package Common_Library is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    type Text_Array is array (Long_Long_Integer range <>) of Ada.Strings.Unbounded.Unbounded_String;
    function Read_Character return String;
    function Read_Line return String;
    function Read_File (Path : String) return String;
    function Read_File_Lines (Path : String) return Text_Array;
    procedure Write_File (Path, Contents : String);
    procedure Append_File (Path, Contents : String);
    function Read_File_Bytes (Path : String) return Integer_Array;
    procedure Write_File_Bytes (Path : String; Values : Integer_Array);
    procedure Print_Line (Text : String);
    procedure Write_Text (Text : String);
    procedure Write_Integer (Number : Long_Long_Integer);
    procedure End_Line;
end Common_Library;
