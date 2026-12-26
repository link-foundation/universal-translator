# Standard-output operations of the common library for Ruby.

def print_line(text)
  $stdout.write("#{text}\n")
end

def write_text(text)
  $stdout.write(text)
end

def write_integer(integer)
  $stdout.write(integer.to_s)
end

def end_line
  $stdout.write("\n")
end

def map_create
  {}
end

def map_set(values, key, value)
  values[key] = value
  nil
end

def map_get(values, key)
  values.fetch(key)
end

def map_has(values, key)
  values.key?(key)
end

def map_keys(values)
  values.keys.sort
end

def map_size(values)
  values.length
end

def stack_create
  []
end

def stack_push(values, value)
  values.push(value)
  nil
end

def stack_pop(values)
  values.fetch(-1)
  values.pop
end

def stack_peek(values)
  values.fetch(-1)
end

alias stack_size map_size
alias queue_create stack_create
alias queue_enqueue stack_push

def queue_dequeue(values)
  values.fetch(0)
  values.shift
end

def queue_peek(values)
  values.fetch(0)
end

alias queue_size map_size

def read_character
  first = $stdin.getbyte
  return "" unless first

  extra = first < 128 ? 0 : first < 224 ? 1 : first < 240 ? 2 : 3
  (first.chr(Encoding::BINARY) + $stdin.read(extra)).force_encoding(Encoding::UTF_8)
end

def read_line
  ($stdin.gets("\n") || +"").sub(/\r?\n\z/, "").force_encoding(Encoding::UTF_8)
end

def read_file(path)
  File.binread(path).force_encoding(Encoding::UTF_8)
end

def read_file_lines(path)
  File.foreach(path, "\n", mode: "rb").map do |line|
    line.sub(/\r?\n\z/, "").force_encoding(Encoding::UTF_8)
  end
end

def write_file(path, contents)
  File.binwrite(path, contents.encode(Encoding::UTF_8))
  nil
end

def append_file(path, contents)
  File.open(path, 'ab') { |file| file.write(contents.encode(Encoding::UTF_8)) }
  nil
end

def read_file_bytes(path)
  File.binread(path).bytes
end

def write_file_bytes(path, bytes)
  unless bytes.all? { |byte| byte.is_a?(Integer) && byte.between?(0, 255) }
    raise RangeError, "File byte values must be integers from 0 to 255"
  end

  File.binwrite(path, bytes.pack("C*"))
  nil
end

def process_arguments(include_program)
  include_program ? [$PROGRAM_NAME, *ARGV] : ARGV.dup
end

def is_file(path)
  File.file?(path)
end

def is_directory(path)
  File.directory?(path)
end

def is_symlink(path)
  File.symlink?(path)
end

def list_directory(path)
  Dir.entries(path).reject { |name| name == '.' || name == '..' }.sort
end

def real_path(path)
  File.realpath(path)
end

def file_size(path)
  File.size(path)
end

def make_directory(path)
  Dir.mkdir(path)
rescue Errno::EEXIST
  raise unless File.directory?(path)
end

def remove_file(path)
  File.unlink(path)
end

def remove_directory(path)
  Dir.rmdir(path)
end

def rename_path(path, destination)
  File.rename(path, destination)
end

def try_truncate_file(path, size)
  return false if size < 0
  File.open(path, 'r+b') do |file|
    info = file.stat
    return false unless info.file? && size < info.size
    file.truncate(size)
  end
  true
rescue SystemCallError
  false
end

def thread_start(worker)
  Thread.new { worker.call }
end

def thread_join(worker)
  worker.value
end

def tcp_listen(host, port)
  require 'socket'
  TCPServer.new(host, port)
end

def tcp_local_port(listener)
  listener.local_address.ip_port
end

def tcp_connect(host, port)
  require 'socket'
  TCPSocket.new(host, port)
end

def tcp_accept(listener)
  listener.accept
end

def tcp_send(stream, text)
  stream.write(text.encode(Encoding::UTF_8))
end

def tcp_receive(stream, byte_count)
  raise ArgumentError, 'Negative TCP receive size' if byte_count.negative?

  data = stream.read(byte_count)
  raise EOFError, 'Short TCP read' unless data && data.bytesize == byte_count
  data.force_encoding(Encoding::UTF_8)
  raise EncodingError, 'Invalid UTF-8' unless data.valid_encoding?

  data
end

def tcp_close(stream)
  stream.close
end
