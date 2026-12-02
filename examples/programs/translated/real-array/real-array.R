# Real array values retain their fractional part when stored and read.
measurements <- c(1.0, 2.5)
measurements[1L] <- measurements[1L] + 2.75
measurements[2L] <- measurements[2L] - 43L
cat(length(measurements), "\n", sep = "")
cat(measurements[1L], "\n", sep = "")
cat(measurements[2L], "\n", sep = "")
