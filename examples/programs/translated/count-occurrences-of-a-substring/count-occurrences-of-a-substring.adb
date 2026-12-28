-- Count non-overlapping occurrences of a substring

with Ada.Text_IO; use Ada.Text_IO;
with Ada.Strings.UTF_Encoding.Wide_Wide_Strings;

procedure Main is
    package Long_IO is new Integer_IO (Long_Long_Integer); use Long_IO;

    function Ut_Input_integer (Item : Long_Long_Integer) return Long_Long_Integer is (Item);

    -- Universal Translator Unicode scalar operation: ut_scalar_length
    function ut_scalar_length (Text : String) return Long_Long_Integer is
    begin
        return Ada.Strings.UTF_Encoding.Wide_Wide_Strings.Decode (" " & Text)'Length - 1;
    end ut_scalar_length;

    -- Universal Translator Unicode scalar operation: ut_scalar_slice
    function ut_scalar_slice (Text : String; First, Last : Long_Long_Integer) return String is
        package UTF8 renames Ada.Strings.UTF_Encoding.Wide_Wide_Strings;
        Scalars : constant Wide_Wide_String := UTF8.Decode (" " & Text);
        Low : constant Long_Long_Integer := Long_Long_Integer'Max (First, 0);
        High : constant Long_Long_Integer := Long_Long_Integer'Min (Last, Scalars'Length - 1);
    begin
        if High <= Low then
            return "";
        end if;
        return UTF8.Encode (Scalars (Scalars'First + 1 + Natural (Low) .. Scalars'First + Natural (High)));
    end ut_scalar_slice;

    -- Universal Translator Unicode scalar operation: ut_scalar_compare
    function ut_scalar_compare (Left, Right : String) return Long_Long_Integer is
    begin
        return (if Left < Right then -1 elsif Left > Right then 1 else 0);
    end ut_scalar_compare;

    function Occurrences (Haystack : String; Needle : String) return Long_Long_Integer is
        Width : Long_Long_Integer;
        Count : Long_Long_Integer;
        Index : Long_Long_Integer;
        Size : Long_Long_Integer;
    begin
        Width := Ut_Input_integer (ut_scalar_length(Needle));
        if Width = 0 then
            return 0;
        end if;
        Count := 0;
        Index := 0;
        Size := ut_scalar_length(Haystack);
        while Index + Width <= Size loop
            if ut_scalar_compare(ut_scalar_slice(Haystack, Index, Index + Width), Needle) = 0 then
                Count := Count + 1;
                Index := Index + Width;
            else
                Index := Index + 1;
            end if;
        end loop;
        return Count;
    end Occurrences;

begin
    Put (Occurrences ("😀a😀a😀", "😀a"), 0); New_Line;
    Put (Occurrences ("aaaaa", "aa"), 0); New_Line;
    Put (Occurrences ("😀", ""), 0); New_Line;
end Main;
