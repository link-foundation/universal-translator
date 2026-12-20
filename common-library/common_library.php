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
