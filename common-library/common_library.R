# Standard streams and byte-file operations of the common library for R.

# R character strings cannot contain NUL. Keep such lines as raw UTF-8.
# Keep one connection across calls so that buffered bytes are never lost.
read_line <- local({
  input <- NULL
  function() {
    if (is.null(input)) input <<- file("stdin", "rb")
    bytes <- raw(128L)
    size <- 0L
    repeat {
      byte <- readBin(input, "raw", 1L)
      if (!length(byte)) break
      if (byte == 10L) {
        if (size && bytes[[size]] == 13L) size <- size - 1L
        break
      }
      if (size == length(bytes)) length(bytes) <- size * 2L
      size <- size + 1L
      bytes[[size]] <- byte
    }
    value <- bytes[seq_len(size)]
    if (any(value == 0L)) return(value)
    text <- rawToChar(value)
    Encoding(text) <- "UTF-8"
    text
  }
})

ut_input_codes <- function(text) {
  if (!is.raw(text)) return(utf8ToInt(enc2utf8(text)))
  # Count UTF-8 leading bytes to restore zeros at scalar offsets.
  bytes <- as.integer(text)
  zeros <- which(bytes == 0L)
  offsets <- cumsum(bytes < 128L | bytes >= 192L)
  text[zeros] <- as.raw(1L)
  result <- utf8ToInt(rawToChar(text))
  result[offsets[zeros]] <- 0L
  result
}

ut_input_text <- function(codes) {
  if (!any(codes == 0L)) return(intToUtf8(codes))
  zeros <- which(codes == 0L)
  codes[zeros] <- 1L
  bytes <- charToRaw(intToUtf8(codes))
  starts <- which(as.integer(bytes) < 128L | as.integer(bytes) >= 192L)
  bytes[starts[zeros]] <- as.raw(0L)
  bytes
}

write_text <- function(text) {
  if (!is.raw(text)) return(cat(text, sep = ""))
  # stdout() is a text-only connection in R. Pass binary data to the
  # inherited descriptor without interpolating any user input in a command.
  flush(stdout())
  output <- pipe("cat", "wb")
  on.exit(close(output))
  writeBin(text, output)
}

print_line <- function(text) {
  write_text(text)
  end_line()
}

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
