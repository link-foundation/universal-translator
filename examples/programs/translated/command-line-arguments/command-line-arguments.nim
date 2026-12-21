# Print each command-line argument in order.

import common_library

let argumentsList = processArguments(false)
for argument in argumentsList:
    echo argument
