with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.Unbounded; use Ada.Strings.Unbounded;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    type Integer_Array is array (Long_Long_Integer range <>) of Long_Long_Integer;

    -- Universal Translator UTF-16 operation: ut_utf16_length
    function ut_utf16_length (Text : String) return Long_Long_Integer is
        Units : Long_Long_Integer := 0;
    begin
        for Octet of Text loop
            if Character'Pos (Octet) not in 128 .. 191 then
                Units := Units + 1;
            end if;
            if Character'Pos (Octet) >= 240 then
                Units := Units + 1;
            end if;
        end loop;
        return Units;
    end ut_utf16_length;

    Signed_Value : Long_Long_Integer;
    Text : Unbounded_String;

begin
    -- Find an absolute value and count the elements of an array and a string.
    Signed_Value := -4;
    declare
        Items : constant Integer_Array (0 .. 2) := [1, 2, 3];
    begin
        Text := Ada.Strings.Unbounded.To_Unbounded_String ("a😀");
        Put (abs(Signed_Value), 0); New_Line;
        Put (Items'Length, 0); New_Line;
        Put (ut_utf16_length(Ada.Strings.Unbounded.To_String (Text)), 0); New_Line;
    end;
end Main;
