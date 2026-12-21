# Writes a real using the shortest round-tripping decimal.
ut_real_text <- function(value) {
    if (base::is.nan(value)) return("NaN")
    if (base::is.na(value)) return("NA")
    sign <- if (value < 0 || (value == 0 && 1 / value < 0)) "-" else ""
    if (base::is.infinite(value)) return(base::paste0(sign, "Infinity"))
    if (value == 0) return(base::paste0(sign, "0"))
    magnitude <- base::abs(value)

    adjacent <- function(digits, step) {
        split <- base::max(0L, base::nchar(digits) - 8L)
        high <- if (split == 0L) 0L else base::as.integer(base::substr(digits, 1L, split))
        low <- base::as.integer(base::substring(digits, split + 1L)) + step
        if (low >= 100000000L) {
            high <- high + 1L
            low <- low - 100000000L
        }
        if (low < 0L) {
            high <- high - 1L
            low <- low + 100000000L
        }
        if (high == 0L) return(base::as.character(low))
        base::paste0(high, base::sprintf("%08d", low))
    }

    roundTrips <- function(digits, scale) {
        base::as.double(base::paste0(digits, "e", scale)) == magnitude
    }

    for (precision in 0L:16L) {
        candidate <- base::sprintf("%.*e", precision, magnitude)
        parts <- base::strsplit(candidate, "e", fixed = TRUE)[[1]]
        digits <- base::sub(".", "", parts[1], fixed = TRUE)
        scale <- base::as.integer(parts[2]) - precision
        if (roundTrips(digits, scale)) break

        # A power of two can have unequal distances to its rounding boundaries.
        # Try the adjacent decimals when the nearest one does not round back.
        boundary <- base::grepl("^10*$", digits)
        lower <- if (boundary) base::strrep("9", base::nchar(digits)) else adjacent(digits, -1L)
        lowerScale <- if (boundary) scale - 1L else scale
        if (roundTrips(lower, lowerScale)) {
            digits <- lower
            scale <- lowerScale
            break
        }
        upper <- adjacent(digits, 1L)
        if (roundTrips(upper, scale)) {
            digits <- upper
            break
        }
    }

    point <- base::nchar(digits) + scale
    digits <- base::sub("0+$", "", digits)
    if (-6L < point && point <= 0L) return(base::paste0(sign, "0.", base::strrep("0", -point), digits))
    if (0L < point && point <= 21L) {
        if (base::nchar(digits) <= point) return(base::paste0(sign, digits, base::strrep("0", point - base::nchar(digits))))
        return(base::paste0(sign, base::substr(digits, 1L, point), ".", base::substring(digits, point + 1L)))
    }
    fraction <- if (base::nchar(digits) > 1L) base::paste0(".", base::substring(digits, 2L)) else ""
    exponent <- if (point <= 0L) "e" else "e+"
    base::paste0(sign, base::substr(digits, 1L, 1L), fraction, exponent, point - 1L)
}

# Universal Translator I/O operation: ut_integer_text
ut_integer_text <- function(value) {
    if (value == 0) return("0")
    base::sprintf("%.0f", value)
}

# Real array values retain their fractional part when stored and read.
measurements <- c(1.0, 2.5)
measurements[1L] <- measurements[1L] + 2.75
measurements[2L] <- measurements[2L] - 43L
cat(ut_integer_text(length(measurements)), "\n", sep = "")
cat(ut_real_text(measurements[1L]), "\n", sep = "")
cat(ut_real_text(measurements[2L]), "\n", sep = "")
