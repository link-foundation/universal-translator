<?php

// Common library operations for PHP.

function printLine($text)
{
    echo $text, "\n";
}

function writeText($text)
{
    echo $text;
}

function writeInteger($integer)
{
    echo $integer;
}

function endLine()
{
    echo "\n";
}

function processArguments($includeProgram)
{
    return array_slice($_SERVER['argv'], $includeProgram ? 0 : 1);
}

function readCharacter()
{
    $bytes = fgetc(STDIN);
    if ($bytes === false) {
        return '';
    }
    $lead = ord($bytes);
    $width = $lead < 128 ? 1 : ($lead < 224 ? 2 : ($lead < 240 ? 3 : 4));
    for ($i = 1; $i < $width; ++$i) {
        $next = fgetc(STDIN);
        if ($next === false) {
            throw new RuntimeException("Truncated UTF-8 character");
        }
        $bytes .= $next;
    }
    return $bytes;
}

// PHP's built-in readline is case insensitive and uses interactive input.
function utReadLine()
{
    $line = fgets(STDIN);
    if ($line === false) {
        return '';
    }
    if (substr($line, -1) === "\n") {
        return substr($line, 0, substr($line, -2) === "\r\n" ? -2 : -1);
    }
    return $line;
}

// Prefix this operation to avoid PHP's case-insensitive readfile built-in.
function utReadFile($path)
{
    $contents = file_get_contents($path);
    if ($contents === false) {
        throw new RuntimeException("Could not read bytes from " . $path);
    }
    return $contents;
}

function readFileLines($path)
{
    $lines = preg_split('/\r?\n/', utReadFile($path));
    if (end($lines) === '') {
        array_pop($lines);
    }
    return $lines;
}

function readFileBytes($path)
{
    return array_values(unpack('C*', utReadFile($path)));
}

function writeFile($path, $text)
{
    if (file_put_contents($path, $text) !== strlen($text)) {
        throw new RuntimeException("Could not write bytes to " . $path);
    }
}

function appendFile($path, $text)
{
    if (file_put_contents($path, $text, FILE_APPEND | LOCK_EX) !== strlen($text)) {
        throw new RuntimeException("Could not append bytes to " . $path);
    }
}

function writeFileBytes($path, $contents)
{
    if (!is_array($contents)) {
        throw new InvalidArgumentException('File contents must be an array of bytes');
    }
    $payload = '';
    $offset = 0;
    foreach ($contents as $index => $byte) {
        if ($index !== $offset) {
            throw new RangeException('File byte values must have consecutive integer indices');
        }
        if (!is_int($byte) || $byte < 0 || $byte > 255) {
            throw new RangeException('File byte values must be integers from 0 to 255');
        }
        $payload .= chr($byte);
        $offset++;
    }
    writeFile($path, $payload);
}

// Use ut names to avoid collisions with PHP's case-insensitive built-ins.
function utIsFile($path)
{
    clearstatcache();
    return is_file($path);
}

function utIsDirectory($path)
{
    clearstatcache();
    return is_dir($path);
}

function utIsSymlink($path)
{
    clearstatcache();
    return is_link($path);
}

function utListDirectory($path)
{
    $entries = scandir($path, SCANDIR_SORT_NONE);
    if ($entries === false) {
        throw new RuntimeException("Cannot list " . $path);
    }
    $entries = array_diff($entries, array('.', '..'));
    sort($entries, SORT_STRING);
    return $entries;
}

function utRealPath($path)
{
    clearstatcache(true);
    $target = realpath($path);
    if ($target === false) {
        throw new RuntimeException("Cannot resolve " . $path);
    }
    return $target;
}

function utFileSize($path)
{
    clearstatcache();
    $size = filesize($path);
    if ($size === false) {
        throw new RuntimeException("Cannot get size of " . $path);
    }
    return $size;
}

function utMakeDirectory($path)
{
    if (!utIsDirectory($path) && !mkdir($path)) {
        throw new RuntimeException("Cannot create " . $path);
    }
}

function utRemoveFile($path)
{
    if (!unlink($path)) {
        throw new RuntimeException("Cannot remove file " . $path);
    }
}

function utRemoveDirectory($path)
{
    if (!rmdir($path)) {
        throw new RuntimeException("Cannot remove directory " . $path);
    }
}

function utRenamePath($path, $destination)
{
    if (!rename($path, $destination)) {
        throw new RuntimeException("Cannot rename " . $path);
    }
}

function utTryTruncateFile($path, $size)
{
    if ($size < 0 || !utIsFile($path)) {
        return false;
    }
    $file = @fopen($path, 'r+b');
    if ($file === false) {
        return false;
    }
    $info = fstat($file);
    $ok = $info !== false && $size < $info['size'] && ftruncate($file, $size);
    return fclose($file) && $ok;
}

// Object handles retain identity when the collection is passed to a function.
function mapCreate() { return (object) array('items' => array()); }
// Prefixes keep decimal strings from becoming integer array keys.
function mapSet($map, $key, $value) { $map->items[':' . $key] = $value; }
function mapHas($map, $key) { return array_key_exists(':' . $key, $map->items); }
function mapGet($map, $key)
{
    if (!mapHas($map, $key)) {
        throw new OutOfBoundsException('Missing map key');
    }
    return $map->items[':' . $key];
}
function mapKeys($map)
{
    $keys = array();
    foreach ($map->items as $key => $value) {
        $keys[] = substr($key, 1);
    }
    sort($keys, SORT_STRING);
    return $keys;
}
function mapSize($map) { return count($map->items); }

function stackCreate() { return (object) array('items' => array()); }
function stackPush($stack, $value) { $stack->items[] = $value; }
function stackPeek($stack)
{
    if (!$stack->items) {
        throw new UnderflowException('Empty stack');
    }
    return $stack->items[count($stack->items) - 1];
}
function stackPop($stack)
{
    stackPeek($stack);
    return array_pop($stack->items);
}
function stackSize($stack) { return count($stack->items); }

function queueCreate() { return new SplQueue(); }
function queueEnqueue($queue, $value) { $queue->enqueue($value); }
function queuePeek($queue) { return $queue->bottom(); }
function queueDequeue($queue) { return $queue->dequeue(); }
function queueSize($queue) { return $queue->count(); }

// The CLI can fork an isolated PHP interpreter. Transmit only the worker's
// integer result over the private pair and always reap the child on join.
function threadStart($worker)
{
    if (!is_callable($worker)) throw new InvalidArgumentException("Invalid worker");
    $pair = stream_socket_pair(STREAM_PF_UNIX, STREAM_SOCK_STREAM, 0);
    if ($pair === false) throw new RuntimeException("Cannot open worker pipe");
    $pid = pcntl_fork();
    if ($pid === -1) throw new RuntimeException("Cannot fork worker");
    if ($pid === 0) {
        fclose($pair[0]);
        $result = call_user_func($worker);
        if (!is_int($result)) exit(1);
        tcpSend($pair[1], (string) $result);
        fclose($pair[1]);
        exit(0);
    }
    fclose($pair[1]);
    return array($pid, $pair[0]);
}

function threadJoin($handle)
{
    list($pid, $channel) = $handle;
    if (!is_resource($channel)) throw new RuntimeException("Already joined worker");
    $value = stream_get_contents($channel);
    fclose($channel);
    if (pcntl_waitpid($pid, $status) !== $pid || !pcntl_wifexited($status)
        || pcntl_wexitstatus($status) !== 0 || (string) (int) $value !== $value) {
        throw new RuntimeException("Worker failed");
    }
    return (int) $value;
}

function utTcpAddress($host, $port)
{
    if ($port < 0 || $port > 65535) throw new InvalidArgumentException("Invalid TCP port");
    return 'tcp://' . (strpos($host, ':') === false ? $host : '[' . $host . ']') . ':' . $port;
}

function tcpListen($host, $port)
{
    $listener = stream_socket_server(utTcpAddress($host, $port), $code, $error);
    if (!$listener) throw new RuntimeException($error);
    return $listener;
}

function tcpLocalPort($listener)
{
    $address = stream_socket_get_name($listener, false);
    if (!$address) throw new RuntimeException("No TCP address");
    return (int) substr($address, strrpos($address, ':') + 1);
}

function tcpConnect($host, $port)
{
    $stream = stream_socket_client(utTcpAddress($host, $port), $code, $error);
    if (!$stream) throw new RuntimeException($error);
    return $stream;
}

function tcpAccept($listener)
{
    $stream = stream_socket_accept($listener);
    if (!$stream) throw new RuntimeException("TCP accept failed");
    return $stream;
}

function tcpSend($stream, $text)
{
    for ($i = 0; $i < strlen($text); $i += $written) {
        $written = fwrite($stream, substr($text, $i));
        if (!$written) throw new RuntimeException("TCP write failed");
    }
}

function tcpReceive($stream, $count)
{
    if ($count < 0) throw new InvalidArgumentException("Negative byte count");
    $result = '';
    while (strlen($result) < $count) {
        $chunk = fread($stream, min(65536, $count - strlen($result)));
        if ($chunk === '' || $chunk === false) throw new RuntimeException("Short TCP read");
        $result .= $chunk;
    }
    if (!preg_match('//u', $result)) throw new RuntimeException("Invalid UTF-8");
    return $result;
}

function tcpClose($stream) { fclose($stream); }
