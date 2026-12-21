function value = random_below(limit)
    persistent bound tape position
    if isempty(position)
        bound = str2double(getenv('UT_NATIVE_RANDOM_BOUND'));
        tape = sscanf(getenv('UT_NATIVE_RANDOM_VALUES'), '%d,');
        position = 1;
    end
    if limit ~= bound
        record('B');
        error('random draw bound differs from fixture');
    end
    if position > numel(tape)
        record('E');
        error('random draw after fixture exhaustion');
    end
    record('+');
    value = tape(position);
    position = position + 1;
end

function record(event)
    progress = fopen(getenv('UT_NATIVE_RANDOM_PROGRESS'), 'ab');
    if progress < 0
        error('cannot open random draw progress file');
    end
    written = fwrite(progress, event, 'char');
    closed = fclose(progress);
    if written ~= 1 || closed ~= 0
        error('cannot write random draw progress');
    end
end
