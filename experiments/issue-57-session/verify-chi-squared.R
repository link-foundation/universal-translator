# Feed the four columns produced by page 18204 to R on standard input.
actual <- as.matrix(read.table(file("stdin")))
tables <- list(
  matrix(c(77, 23, 88, 12, 79, 21, 81, 19), ncol = 2, byrow = TRUE),
  matrix(c(15, 5, 21, 9, 24, 16), ncol = 2, byrow = TRUE),
  matrix(c(1, 1, 2, 2), ncol = 2, byrow = TRUE)
)
# Small counts are intentional. Compare Pearson statistics without Yates'
# correction, including the exactly proportional table.
tests <- lapply(tables, function(counts) {
  suppressWarnings(chisq.test(counts, correct = FALSE))
})
df <- c(rep(1:5, each = 11), 3, 3, vapply(tests, "[[", numeric(1), "parameter"))
x <- c(rep(0:10, 5), 16, 32, vapply(tests, "[[", numeric(1), "statistic"))
expected <- cbind(x, dchisq(x, df), pchisq(x, df), pchisq(x, df, lower.tail = FALSE))
stopifnot(identical(dim(actual), dim(expected)), !anyNA(actual))
infinite <- is.infinite(expected)
stopifnot(all(is.infinite(actual) == infinite), all(actual[infinite] > 0))
delta <- max(abs(actual[!infinite] - expected[!infinite]))
stopifnot(delta < 5.1e-13)
cat(nrow(actual), "rows agree with R. Maximum absolute error", delta, "\n")
cat("Airport statistic", tests[[1]]$statistic, "and p-value", tests[[1]]$p.value, "\n")
