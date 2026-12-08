1;

% Universal Translator bounded random operation: ut_random_below2
function result = ut_random_below2(limit)
    if ~isscalar(limit) || limit < 1 || limit > 2147483647 || limit ~= fix(limit)
        error('invalid bounded random draw');
    end
    if isempty(getenv('UT_NATIVE_RANDOM_PROGRESS'))
        result = randi(limit) - 1;
    else
        result = ut_rosetta_replay.random_below(limit);
    end
end

while true
    chosen = ut_random_below2(20);
    fprintf('%d\n', chosen);
    if chosen == 10
        break;
    end
    other = ut_random_below2(20);
    fprintf('%d\n', other);
end
