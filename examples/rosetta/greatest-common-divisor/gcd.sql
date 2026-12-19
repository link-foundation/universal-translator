WITH RECURSIVE
  arguments(id, a, b) AS (
    VALUES
      (0, 1071, 462),
      (1, 462, 1071),
      (2, -81, -57),
      (3, 27, -18),
      (4, 0, -42),
      (5, -42, 0),
      (6, 0, 0),
      (7, 46368, 28657),
      (8, 40902, 24140)
  ),
  euclid(id, a, b) AS (
    SELECT id, a, b FROM arguments
    UNION ALL
    SELECT id, b, a % b FROM euclid WHERE b <> 0
  )
SELECT abs(a) FROM euclid WHERE b = 0 ORDER BY id;
