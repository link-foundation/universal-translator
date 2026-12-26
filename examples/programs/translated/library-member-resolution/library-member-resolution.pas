program Main;

// Universal Translator UTF-16 operation: ut_utf16_length
function ut_utf16_length(text: UTF8String): Int64;
begin
    Exit(System.Length(System.UTF8Decode(text)));
end;

var
    SignedValue: Int64;
    Items: array of Int64;
    Text: String;

begin
    // Find an absolute value and count the elements of an array and a string.
    SignedValue := -4;
    Items := [1, 2, 3];
    Text := 'a😀';
    WriteLn(abs(SignedValue));
    WriteLn(Length(Items));
    WriteLn(ut_utf16_length(Text));
end.
