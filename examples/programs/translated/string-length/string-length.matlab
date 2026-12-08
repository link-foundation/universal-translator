% Count the scalar values in a text

1;

% Universal Translator Unicode scalar operation: ut_scalar_length
function result = ut_scalar_length(text)
    result = sum(bitand(unicode2native(text, 'UTF-8'), 192) ~= 128);
end


input = 'a😀é';
fprintf('%d\n', ut_scalar_length(input));
fprintf('%d\n', ut_scalar_length(''));
