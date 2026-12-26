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
