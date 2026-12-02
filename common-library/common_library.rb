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

def process_arguments(include_program)
  include_program ? [$PROGRAM_NAME, *ARGV] : ARGV.dup
end
