WITH RECURSIVE rolls(step, phase, candidate) AS (
  SELECT 0, 0, ut_random_below(20)
  UNION ALL
  SELECT step + 1, 1 - phase,
         UT_RANDOM_BELOW(CASE WHEN phase = 0 THEN 20 ELSE 20 END)
  FROM rolls
  WHERE phase = 1 OR candidate <> 10
)
SELECT candidate FROM Rolls ORDER BY step;
