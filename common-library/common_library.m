% Shared I/O for the MATLAB profile running in GNU Octave.
% Resolve this file relative to the script, and data paths relative to pwd.

1;

function print_line(text)
    fprintf('%s\n', text);
end

function write_text(text)
    fprintf('%s', text);
end

function write_integer(integer)
    fprintf('%d', integer);
end

function end_line()
    fprintf('\n');
end

function text = read_line()
    % Octave's fgets treats a bare CR as a line boundary. Only LF ends
    % a line here, and a CR is removed only when immediately before LF.
    bytes = zeros(1, 128, 'uint8');
    count = 0;
    while true
        octet = fread(stdin, 1, 'uint8');
        if isempty(octet)
            break;
        elseif octet == 10
            if count > 0 && bytes(count) == 13
                count = count - 1;
            end
            break;
        end
        if count == numel(bytes)
            bytes(2 * count) = 0;
        end
        count = count + 1;
        bytes(count) = octet;
    end
    text = char(bytes(1:count));
end

function bytes = read_file_bytes(path)
    [file, message] = fopen(path, 'rb');
    if file < 0
        error('%s', message);
    end
    bytes = fread(file, Inf, 'uint8')';
    [message, status] = ferror(file);
    if fclose(file) ~= 0 || status ~= 0
        error('Cannot read %s: %s', path, message);
    end
end

function write_file_bytes(path, bytes)
    if ~isreal(bytes) || any(bytes(:) < 0 | bytes(:) > 255 | bytes(:) ~= fix(bytes(:)))
        error('Expected integer bytes from 0 to 255');
    end
    [file, message] = fopen(path, 'wb');
    if file < 0
        error('%s', message);
    end
    count = fwrite(file, bytes, 'uint8');
    if fclose(file) ~= 0 || count ~= numel(bytes)
        error('Cannot write %s', path);
    end
end
