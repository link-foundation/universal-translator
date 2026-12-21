# Print each command-line argument in order.

require_relative "common_library"

arguments_list = process_arguments(false)
for argument in arguments_list
    print(argument, "\n")
end
