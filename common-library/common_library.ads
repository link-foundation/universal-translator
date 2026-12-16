--  Standard streams and binary files for Ada.
package Common_Library is
    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;
    function Read_Line return String;
    function Read_File_Bytes (Path : String) return Integer_Array;
    procedure Write_File_Bytes (Path : String; Values : Integer_Array);
    procedure Print_Line (Text : String);
    procedure Write_Text (Text : String);
    procedure Write_Integer (Number : Long_Long_Integer);
    procedure End_Line;
end Common_Library;
