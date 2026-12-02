# Print each command-line argument in order.

from common_library import process_arguments

arguments_list = process_arguments(False)
for argument in arguments_list:
    print(argument)
