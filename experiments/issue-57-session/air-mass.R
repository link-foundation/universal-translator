# Check the pinned sea-level and flight-level rows against adaptive
# quadrature in metres, using the physical density and a vertical column.
for (a in c(0, 13700)) {
  radius <- 6371000 + a
  zenith <- 8500 * exp(-a / 8500)
  for (z in seq(0, 90, 5)) {
    density <- function(x) {
      y <- radius + x * cos(z * pi / 180)
      height <- sqrt(y^2 + (x * sin(z * pi / 180))^2) - 6371000
      exp(-height / 8500)
    }
    # At 3000 km even a horizontal ray is over 660 km higher and
    # gains at least 0.4 m of altitude per metre from then on.
    column <- integrate(density, 0, 3000000, rel.tol = 1e-10)
    cat(sprintf("%.5f\n", column$value / zenith))
  }
}
