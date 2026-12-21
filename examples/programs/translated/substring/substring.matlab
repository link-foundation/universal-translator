% Extract a range by scalar position

1;

% Universal Translator Unicode scalar operation: ut_scalar_slice
function result = ut_scalar_slice(text, first, last)
    bytes = unicode2native(text, 'UTF-8');
    starts = find(bitand(bytes, 192) ~= 128);
    first = max(0, first);
    last = min(numel(starts), last);
    result = '';
    if first < last
        starts(end + 1) = numel(bytes) + 1;
        result = native2unicode(bytes(starts(first + 1):starts(last + 1) - 1), 'UTF-8');
    end
end


input = 'a😀éz';
fprintf('%s\n', ut_scalar_slice(input, 1, 4));
fprintf('%s\n', ut_scalar_slice(input, -2, 2));
fprintf('%s\n', ut_scalar_slice(input, 4, 2));
