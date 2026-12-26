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

function args = process_arguments(include_program)
    args = argv();
    if include_program
        args = [{program_invocation_name()}; args(:)];
    end
end

function text = read_file(path)
    text = char(read_file_bytes(path));
end

function write_file(path, text)
    write_file_bytes(path, uint8(text));
end

function lines = read_file_lines(path)
    text = read_file(path);
    ends = find(text == 10);
    lines = cell(1, numel(ends) + (~isempty(text) && text(end) ~= 10));
    first = 1;
    for i = 1:numel(ends)
        last = ends(i) - 1;
        if last >= first && text(last) == 13
            last = last - 1;
        end
        lines{i} = text(first:last);
        first = ends(i) + 1;
    end
    if first <= numel(text)
        lines{end} = text(first:end);
    end
end

% The key prefix also represents the empty string in a containers.Map.
function items = map_create()
    items = containers.Map('KeyType', 'char', 'ValueType', 'any');
end

function map_set(items, key, value)
    items(['k', key]) = value;
end

function value = map_get(items, key)
    value = items(['k', key]);
end

function present = map_has(items, key)
    present = isKey(items, ['k', key]);
end

function count = map_size(items)
    count = items.Count;
end

function names = map_keys(items)
    names = sort(keys(items));
    for index = 1:numel(names)
        names{index} = names{index}(2:end);
    end
end

% Store the cell array behind a handle so calls mutate the same sequence.
function items = stack_create()
    items = map_create();
    items('values') = {};
end

function stack_push(items, value)
    values = items('values');
    values{end + 1} = value;
    items('values') = values;
end

function count = stack_size(items)
    count = numel(items('values'));
end

function value = stack_peek(items)
    values = items('values');
    value = values{end};
end

function value = stack_pop(items)
    values = items('values');
    value = values{end};
    values(end) = [];
    items('values') = values;
end

function items = queue_create()
    items = stack_create();
end

function queue_enqueue(items, value)
    stack_push(items, value);
end

function count = queue_size(items)
    count = stack_size(items);
end

function value = queue_peek(items)
    values = items('values');
    value = values{1};
end

function value = queue_dequeue(items)
    values = items('values');
    value = values{1};
    values(1) = [];
    items('values') = values;
end

% Octave on POSIX. A private pipe carries one integer from each child.
function handle = thread_start(worker)
    [reader, writer, status, message] = pipe();
    if status != 0
        error('%s', message);
    end
    fflush(stdout);
    [pid, message] = fork();
    if pid == 0
        fclose(reader);
        try
            value = worker();
            fprintf(writer, '%.17g\n', value);
            fclose(writer);
            exit(0);
        catch
            exit(1);
        end
    end
    fclose(writer);
    if pid < 0
        fclose(reader);
        error('%s', message);
    end
    handle = [pid, reader];
end

function value = thread_join(handle)
    [pid, status] = waitpid(handle(1));
    line = fgetl(handle(2));
    fclose(handle(2));
    if pid < 0 || !WIFEXITED(status) || WEXITSTATUS(status) != 0 || !ischar(line)
        error('Worker failed');
    end
    value = str2double(line);
end

% Octave's JVM bridge retains sockets by reference. Octave character arrays
% store UTF-8 bytes, whereas Java's InputStream.read returns unsigned octets.
function socket = tcp_listen(host, port)
    address = javaMethod('getByName', 'java.net.InetAddress', host);
    socket = javaObject('java.net.ServerSocket', int32(port), int32(16), address);
end

function port = tcp_local_port(socket)
    port = socket.getLocalPort();
end

function socket = tcp_connect(host, port)
    socket = javaObject('java.net.Socket', host, int32(port));
end

function socket = tcp_accept(listener)
    socket = listener.accept();
end

function tcp_send(socket, text)
    stream = socket.getOutputStream();
    for byte = uint8(text)
        stream.write(int32(byte));
    end
    stream.flush();
end

function text = tcp_receive(socket, count)
    stream = socket.getInputStream();
    bytes = zeros(1, count, 'uint8');
    for i = 1:count
        byte = stream.read();
        if byte < 0
            error('Unexpected EOF in TCP message');
        end
        bytes(i) = byte;
    end
    text = char(bytes);
end

function tcp_close(socket)
    socket.close();
end
