% Reverse the scalar values in a text

1;

% Universal Translator Unicode scalar operation: ut_scalar_characters
function result = ut_scalar_characters(text)
    bytes = unicode2native(text, 'UTF-8');
    starts = [find(bitand(bytes, 192) ~= 128), numel(bytes) + 1];
    result = cell(1, numel(starts) - 1);
    for i = 1:numel(result)
        result{i} = native2unicode(bytes(starts(i):starts(i + 1) - 1), 'UTF-8');
    end
end


input = 'a😀é';
reversed = '';
characters = ut_scalar_characters(input);
for scalar = builtin('reshape', characters, 1, [])
    scalar = scalar{1};
    reversed = sprintf('%s%s', scalar, reversed);
end
fprintf('%s\n', reversed);
