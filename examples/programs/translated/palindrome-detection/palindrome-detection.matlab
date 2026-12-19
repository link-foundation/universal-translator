% Check if a text reads the same in both directions

1;

% Universal Translator Unicode scalar operation: ut_scalar_length
function result = ut_scalar_length(text)
    result = sum(bitand(unicode2native(text, 'UTF-8'), 192) ~= 128);
end

% Universal Translator Unicode scalar operation: ut_scalar_at
function result = ut_scalar_at(text, index)
    bytes = unicode2native(text, 'UTF-8');
    starts = find(bitand(bytes, 192) ~= 128);
    result = '';
    if index >= 0 && index < numel(starts)
        starts(end + 1) = numel(bytes) + 1;
        result = native2unicode(bytes(starts(index + 1):starts(index + 2) - 1), 'UTF-8');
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

function result = palindrome(input)
    size = ut_scalar_length(input);
    for index = 0:size - 1
        first = ut_scalar_at(input, index);
        last = ut_scalar_at(input, size - index - 1);
        if ut_scalar_compare(first, last) ~= 0
            result = 'no';
            return;
        end
    end
    result = 'yes';
    return;
end

fprintf('%s\n', palindrome('😀a😀'));
fprintf('%s\n', palindrome('😀ab'));
fprintf('%s\n', palindrome(''));
