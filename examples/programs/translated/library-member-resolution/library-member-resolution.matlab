1;

% Universal Translator UTF-16 operation: ut_utf16_length
function result = ut_utf16_length(text)
    bytes = unicode2native(text, 'UTF-8');
    result = sum(bitand(bytes, 192) ~= 128) + sum(bytes >= 240);
end


% Find an absolute value and count the elements of an array and a string.
signed_value = -4;
items = [1, 2, 3];
text = 'a😀';
fprintf('%d\n', abs(signed_value));
fprintf('%d\n', numel(items));
fprintf('%d\n', ut_utf16_length(text));
