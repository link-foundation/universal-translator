WITH RECURSIVE ut_table(ut_index, ut_value, ut_step, ut_odd) AS (
  VALUES (0, 0, 0, 0)
  UNION ALL
  SELECT ut_index + 1, ut_value + ut_step + ut_odd,
    ut_step + ut_odd, 1 - ut_odd
  FROM ut_table WHERE ut_index + 1 < 511
),
ut_samples(ut_serial, ut_draw) AS MATERIALIZED (
  VALUES (0, ut_random_below(256))
  UNION ALL
  SELECT ut_serial + 1, ut_random_below(256)
  FROM ut_samples WHERE ut_serial + 1 < 10 + 10
)
SELECT printf('%d %d %d %d', a.ut_draw, b.ut_draw,
  s.ut_value - d.ut_value, a.ut_draw * b.ut_draw)
FROM ut_samples a
JOIN ut_samples b ON b.ut_serial = a.ut_serial + 1
JOIN ut_table s ON s.ut_index = a.ut_draw + b.ut_draw
JOIN ut_table d ON d.ut_index = abs(a.ut_draw - b.ut_draw)
WHERE a.ut_serial % 2 = 0 ORDER BY a.ut_serial;
