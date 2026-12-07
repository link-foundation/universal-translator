# Standard-output and byte-file operations of the common library for R.

print_line <- function(text) cat(text, "\n", sep = "")

write_text <- function(text) cat(text, sep = "")

write_integer <- function(integer) cat(format(integer, scientific = FALSE), sep = "")

end_line <- function() cat("\n")

read_file_bytes <- function(path) {
  input <- file(path, "rb")
  on.exit(close(input))
  blocks <- list()
  repeat {
    octets <- readBin(input, "raw", 65536L)
    if (length(octets) == 0L) break
    blocks[[length(blocks) + 1L]] <- octets
  }
  as.integer(unlist(blocks, use.names = FALSE))
}

write_file_bytes <- function(path, contents) {
  if ((!is.integer(contents) && !is.double(contents)) ||
      anyNA(contents) ||
      any(contents < 0 | contents > 255 | contents != trunc(contents))) {
    stop("File bytes must be integers from 0 to 255")
  }
  invisible(writeBin(as.raw(contents), path))
}
