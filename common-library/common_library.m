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

function text = read_character()
    lead = fread(stdin, 1, 'uint8');
    if isempty(lead)
        text = '';
        return;
    end
    if lead < 128
        text = char(lead);
        return;
    end
    count = 1 + (lead >= 224) + (lead >= 240);
    tail = fread(stdin, count, 'uint8')';
    if lead < 194 || lead > 244 || numel(tail) ~= count || ...
            any(tail < 128 | tail > 191) || ...
            (lead == 224 && tail(1) < 160) || (lead == 237 && tail(1) > 159) || ...
            (lead == 240 && tail(1) < 144) || (lead == 244 && tail(1) > 143)
        error('Invalid UTF-8 input');
    end
    text = char([lead, tail]);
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

function name = ut_data_path(name)
    % Octave expands a leading tilde and fopen can search the load path.
    % Prefix relative paths without collapsing .. across symbolic links.
    if any(name == 0)
        error('Invalid NUL in path');
    end
    if ~isempty(name) && ~is_absolute_filename(name)
        name = [pwd(), filesep(), name];
    end
end

function bytes = read_file_bytes(path)
    [file, message] = fopen(ut_data_path(path), 'rb');
    if file < 0
        error('%s', message);
    end
    unwind_protect
        bytes = fread(file, Inf, 'uint8')';
        [message, status] = ferror(file);
    unwind_protect_cleanup
        closed = fclose(file);
    end_unwind_protect
    if closed ~= 0 || status ~= 0
        error('Cannot read %s: %s', path, message);
    end
end

function write_file_bytes(path, bytes)
    if ~isreal(bytes) || any(bytes(:) < 0 | bytes(:) > 255 | bytes(:) ~= fix(bytes(:)))
        error('Expected integer bytes from 0 to 255');
    end
    ut_store_bytes(path, bytes, 'wb');
end

function ut_store_bytes(path, bytes, mode)
    [file, message] = fopen(ut_data_path(path), mode);
    if file < 0
        error('%s', message);
    end
    unwind_protect
        count = fwrite(file, bytes, 'uint8');
        % fclose alone may discard a buffered write error.
        flushed = fflush(file);
    unwind_protect_cleanup
        closed = fclose(file);
    end_unwind_protect
    if closed ~= 0 || flushed ~= 0 || count ~= numel(bytes)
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

function append_file(path, text)
    ut_store_bytes(path, uint8(text), 'ab');
end

function present = is_file(path)
    [info, status] = stat(ut_data_path(path));
    present = status == 0 && S_ISREG(info.mode);
end

function present = is_directory(path)
    [info, status] = stat(ut_data_path(path));
    present = status == 0 && S_ISDIR(info.mode);
end

function present = is_symlink(path)
    [info, status] = lstat(ut_data_path(path));
    present = status == 0 && S_ISLNK(info.mode);
end

function names = list_directory(path)
    [entries, status, message] = readdir(ut_data_path(path));
    if status ~= 0
        error('%s', message);
    end
    names = sort(entries(~strcmp(entries, '.') & ~strcmp(entries, '..')));
end

function resolved = real_path(path)
    [resolved, status, message] = canonicalize_file_name(ut_data_path(path));
    if status ~= 0
        error('%s', message);
    end
end

function count = file_size(path)
    [info, status, message] = stat(ut_data_path(path));
    if status ~= 0
        error('%s', message);
    end
    count = info.size;
end

function make_directory(path)
    path = ut_data_path(path);
    if is_directory(path)
        return;
    end
    parent = fileparts(path);
    if ~isempty(parent) && ~is_directory(parent)
        error('Missing parent of %s', path);
    end
    [success, message] = mkdir(path);
    if ~success
        error('%s', message);
    end
end

function remove_directory(path)
    [success, message] = rmdir(ut_data_path(path));
    if ~success
        error('%s', message);
    end
end

function remove_file(path)
    [status, message] = unlink(ut_data_path(path));
    if status ~= 0
        error('%s', message);
    end
end

function rename_path(path, destination)
    [status, message] = rename(ut_data_path(path), ut_data_path(destination));
    if status ~= 0
        error('%s', message);
    end
end

function changed = try_truncate_file(path, count)
    changed = false;
    if count < 0 || count ~= fix(count) || any(path == 0) || ~is_file(path)
        return;
    end
    % Use the JVM bridge to open an existing file without creating it.
    try
        file = javaObject('java.io.File', ut_data_path(path));
        options = javaArray('java.nio.file.OpenOption', 1);
        options(1) = javaMethod('valueOf', 'java.nio.file.StandardOpenOption', 'WRITE');
        channel = javaMethod('open', 'java.nio.channels.FileChannel', file.toPath(), options);
        unwind_protect
            if count < channel.size()
                channel.truncate(int64(count));
                changed = true;
            end
        unwind_protect_cleanup
            channel.close();
        end_unwind_protect
    catch
        changed = false;
    end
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
