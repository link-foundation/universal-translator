# Standard streams, arguments and files of the common library for R.

# R strings cannot contain NUL. Keep these values as raw UTF-8 bytes.
ut_decode <- function(bytes) {
  if (any(bytes == 0L)) return(bytes)
  text <- rawToChar(bytes)
  if (!validUTF8(text)) stop("Invalid UTF-8")
  Encoding(text) <- "UTF-8"
  text
}

# Character and line reads share the same buffered connection.
ut_input <- local({
  input <- NULL
  function() {
    if (is.null(input)) input <<- file("stdin", "rb")
    input
  }
})

read_character <- function() {
  input <- ut_input()
  first <- readBin(input, "raw", 1L)
  if (!length(first)) return("")
  lead <- as.integer(first)
  if (lead < 128L) return(ut_decode(first))
  if (lead < 194L || lead > 244L) stop("Invalid UTF-8 lead byte")
  count <- if (lead < 224L) 1L else if (lead < 240L) 2L else 3L
  tail <- readBin(input, "raw", count)
  if (length(tail) != count) stop("Truncated UTF-8 character")
  if (any(as.integer(tail) < 128L | as.integer(tail) > 191L)) stop("Invalid UTF-8")
  ut_decode(c(first, tail))
}

read_line <- function() {
  input <- ut_input()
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
  ut_decode(bytes[seq_len(size)])
}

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
  input <- file(ut_path(path), "rb", raw = TRUE)
  on.exit(close(input))
  blocks <- list()
  repeat {
    octets <- readBin(input, "raw", 65536L)
    if (length(octets) == 0L) break
    blocks[[length(blocks) + 1L]] <- octets
  }
  # Use numeric bytes so positional folds can represent all unsigned 32-bit values.
  as.numeric(unlist(blocks, use.names = FALSE))
}

write_file_bytes <- function(path, contents) {
  # R represents an empty c() as NULL, including a vector with no appends.
  if (is.null(contents)) contents <- integer()
  if ((!is.integer(contents) && !is.double(contents)) ||
      anyNA(contents) ||
      any(contents < 0 | contents > 255 | contents != trunc(contents))) {
    stop("File bytes must be integers from 0 to 255")
  }
  ut_write(path, as.raw(contents), "wb")
}

process_arguments <- function(include_program) {
  args <- commandArgs(trailingOnly = TRUE)
  if (!include_program) return(args)
  script <- grep("^--file=", commandArgs(), value = TRUE)
  program <- if (length(script)) sub("^--file=", "", script[[1L]]) else ""
  c(gsub("~+~", " ", program, fixed = TRUE), args)
}

# file() treats "stdin", URLs and the empty string as special connections.
# Make every relative path refer to a local filesystem entry.
ut_path <- function(path) {
  if (!nzchar(path)) stop("Expected a file path")
  if (startsWith(path, "/")) path else file.path(".", path)
}

read_file <- function(path) ut_decode(as.raw(read_file_bytes(path)))

read_file_lines <- function(path) {
  bytes <- as.raw(read_file_bytes(path))
  if (!length(bytes)) return(character())
  ends <- which(bytes == 10L)
  starts <- c(1L, ends + 1L)
  starts <- starts[starts <= length(bytes)]
  # Only remove a CR immediately before LF. A final unterminated CR is data.
  paired <- ends > 1L & bytes[pmax(1L, ends - 1L)] == 13L
  ends <- ends - 1L - paired
  if (length(starts) > length(ends)) ends <- c(ends, length(bytes))
  lines <- lapply(seq_along(starts), function(i) {
    if (starts[i] > ends[i]) return("")
    ut_decode(bytes[starts[i]:ends[i]])
  })
  if (any(bytes == 0L)) lines else unlist(lines, use.names = FALSE)
}

ut_write <- function(path, contents, mode) {
  bytes <- if (is.raw(contents)) contents else charToRaw(enc2utf8(contents))
  output <- file(ut_path(path), mode, raw = TRUE)
  on.exit(close(output))
  invisible(writeBin(bytes, output))
}

write_file <- function(path, contents) ut_write(path, contents, "wb")
append_file <- function(path, contents) ut_write(path, contents, "ab")

is_file <- function(path) file_test("-f", ut_path(path))
is_directory <- function(path) dir.exists(ut_path(path))
is_symlink <- function(path) {
  link <- Sys.readlink(ut_path(path))
  !is.na(link) && nzchar(link)
}

list_directory <- function(path) {
  if (!is_directory(path)) stop("Expected a directory")
  names <- list.files(ut_path(path), all.files = TRUE, no.. = TRUE)
  sort(enc2utf8(names), method = "radix")
}

real_path <- function(path) normalizePath(ut_path(path), mustWork = TRUE)

file_size <- function(path) {
  size <- file.size(ut_path(path))
  if (is.na(size)) stop("Cannot determine file size")
  size
}

make_directory <- function(path) {
  if (!is_directory(path) && !dir.create(ut_path(path))) stop("Cannot create directory")
  invisible(NULL)
}

remove_file <- function(path) {
  if ((!is_symlink(path) && is_directory(path)) || !file.remove(ut_path(path))) {
    stop("Cannot remove file")
  }
  invisible(NULL)
}

remove_directory <- function(path) {
  if (is_symlink(path) || !is_directory(path) || !file.remove(ut_path(path))) {
    stop("Cannot remove directory")
  }
  invisible(NULL)
}

rename_path <- function(path, destination) {
  if (!file.rename(ut_path(path), ut_path(destination))) stop("Cannot rename path")
  invisible(NULL)
}

try_truncate_file <- function(path, size) {
  if (!is.finite(size) || size < 0 || size != trunc(size) || !is_file(path)) return(FALSE)
  tryCatch({
    if (size >= file_size(path)) return(FALSE)
    output <- file(ut_path(path), "r+b", raw = TRUE)
    on.exit(close(output))
    seek(output, size, origin = "start", rw = "write")
    truncate(output)
    TRUE
  }, error = function(e) FALSE, warning = function(w) FALSE)
}

# Environments retain identity across calls. Keep keys as vector elements so
# that empty strings and keys longer than the R symbol limit are valid.
map_create <- function() {
  map <- new.env(parent = emptyenv())
  map$keys <- character()
  map$values <- list()
  map
}
map_set <- function(map, key, value) {
  index <- match(key, map$keys)
  if (is.na(index)) {
    index <- length(map$keys) + 1L
    map$keys[index] <- enc2utf8(key)
  }
  map$values[[index]] <- value
  invisible(NULL)
}
map_get <- function(map, key) {
  index <- match(key, map$keys)
  if (is.na(index)) stop("Missing map key")
  map$values[[index]]
}
map_has <- function(map, key) key %in% map$keys
map_keys <- function(map) sort(map$keys, method = "radix")
map_size <- function(map) length(map$keys)

stack_create <- function() {
  stack <- new.env(parent = emptyenv())
  stack$values <- list()
  stack
}
stack_size <- function(stack) length(stack$values)
stack_push <- function(stack, value) {
  stack$values[[stack_size(stack) + 1L]] <- value
  invisible(NULL)
}
stack_peek <- function(stack) stack$values[[stack_size(stack)]]
stack_pop <- function(stack) {
  value <- stack_peek(stack)
  stack$values[[stack_size(stack)]] <- NULL
  value
}

queue_create <- stack_create
queue_size <- stack_size
queue_enqueue <- stack_push
queue_peek <- function(queue) queue$values[[1L]]
queue_dequeue <- function(queue) {
  value <- queue_peek(queue)
  queue$values[[1L]] <- NULL
  value
}

# R code must run on its own interpreter thread. Use the standard parallel
# package's separate process to preserve independent start and join.
thread_start <- function(worker) {
    force(worker)
    parallel::mcparallel(worker(), mc.set.seed = FALSE)
}

thread_join <- function(handle) {
    output <- parallel::mccollect(handle)
    if (length(output) != 1L || !is.numeric(output[[1L]])) stop("Worker failed")
    output[[1L]]
}

# R's serverSocket does not expose the port chosen for port zero. Claim a
# free port in the dynamic range without consuming the program's RNG.
tcp_listen <- function(host, port) {
    if (!host %in% c("127.0.0.1", "localhost", "0.0.0.0")) stop("Expected a local listener")
    if (port != 0L) return(list(socket = serverSocket(port), port = port))
    for (i in 0:16383) {
        candidate <- 49152L + (Sys.getpid() + i) %% 16384L
        socket <- tryCatch(suppressWarnings(serverSocket(candidate)), error = function(e) NULL)
        if (!is.null(socket)) return(list(socket = socket, port = candidate))
    }
    stop("No available TCP port")
}

tcp_local_port <- function(listener) listener$port
tcp_connect <- function(host, port) socketConnection(host, port, blocking = TRUE, open = "a+b")
tcp_accept <- function(listener) socketAccept(listener$socket, blocking = TRUE, open = "a+b")
tcp_close <- function(handle) close(if (is.list(handle)) handle$socket else handle)

tcp_send <- function(stream, text) {
    writeBin(charToRaw(enc2utf8(text)), stream)
    flush(stream)
}

tcp_receive <- function(stream, count) {
    if (count < 0L) stop("Negative TCP byte count")
    bytes <- readBin(stream, "raw", n = count)
    if (length(bytes) != count) stop("Short TCP read")
    text <- rawToChar(bytes)
    if (!validUTF8(text)) stop("Invalid UTF-8")
    Encoding(text) <- "UTF-8"
    text
}
