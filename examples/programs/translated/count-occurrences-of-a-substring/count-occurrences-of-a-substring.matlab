% Count non-overlapping occurrences of a substring

1;

% Universal Translator Unicode scalar operation: ut_scalar_length
function result = ut_scalar_length(text)
    result = sum(bitand(unicode2native(text, 'UTF-8'), 192) ~= 128);
end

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

% Universal Translator Unicode scalar operation: ut_scalar_compare
function result = ut_scalar_compare(left, right)
    a = unicode2native(left, 'UTF-8');
    b = unicode2native(right, 'UTF-8');
    for k = 1:min(numel(a), numel(b))
        if a(k) ~= b(k)
            result = sign(double(a(k)) - double(b(k)));
            return;
        end
    end
    result = sign(numel(a) - numel(b));
end

function result = occurrences(haystack, needle)
    width = ut_scalar_length(needle);
    if width == 0
        result = 0;
        return;
    end
    count = 0;
    index = 0;
    size = ut_scalar_length(haystack);
    while index + width <= size
        if ut_scalar_compare(ut_scalar_slice(haystack, index, index + width), needle) == 0
            count = count + 1;
            index = index + width;
        else
            index = index + 1;
        end
    end
    result = count;
    return;
end

fprintf('%d\n', occurrences('😀a😀a😀', '😀a'));
fprintf('%d\n', occurrences('aaaaa', 'aa'));
fprintf('%d\n', occurrences('😀', ''));
