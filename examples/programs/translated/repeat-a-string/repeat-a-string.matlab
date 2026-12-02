1;

% Repeat a text a given number of times
function result = repeat(text, count)
    result_ = '';
    for index = 0:count - 1
        result_ = sprintf('%s%s', result_, text);
    end
    result = result_;
    return;
end

fprintf('%s\n', repeat('ha', 5));
fprintf('%s\n', repeat('*', 3));
