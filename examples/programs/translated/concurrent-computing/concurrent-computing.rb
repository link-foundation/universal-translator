require_relative "common_library"

def count()
    return 6 * 7
end

def double()
    return 2 * 11
end

def start_count()
    return thread_start(method(:count))
end

def collect(worker)
    return thread_join(worker)
end

first = start_count()
second = thread_start(method(:double))
puts collect(first)
puts thread_join(second)
