WITH RECURSIVE
  seeds(key, start, steps) AS (VALUES (7, 10, 2), (2, 1, 3)),
  moving(output_key, value, steps) AS (
    SELECT key, start, steps FROM seeds
    UNION ALL
    SELECT output_key, -value + steps, steps - 1 FROM moving WHERE steps > 0
  )
SELECT value FROM moving WHERE steps <= 0 ORDER BY output_key ASC;
