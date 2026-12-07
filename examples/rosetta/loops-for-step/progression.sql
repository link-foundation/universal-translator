WITH RECURSIVE initial(ordinal, term) AS (
  VALUES (0, -4)
), progression(ordinal, term) AS (
  SELECT ordinal, term FROM initial
  UNION ALL
  SELECT ordinal + 1, term + 3 FROM progression WHERE term <= 7
)
SELECT term FROM progression WHERE term <= 7 ORDER BY ordinal;

WITH RECURSIVE initial(ordinal, term) AS (
  VALUES (0, 0)
), progression(ordinal, term) AS (
  SELECT ordinal, term FROM initial
  UNION ALL
  SELECT ordinal + 1, term + 5 FROM progression WHERE term <= 10
)
SELECT term FROM progression WHERE term <= 10 ORDER BY ordinal;
