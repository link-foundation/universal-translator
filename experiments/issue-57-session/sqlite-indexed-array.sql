WITH RECURSIVE
  ut_fill(ut_position, ut_data) AS (
    SELECT 0, '[]'
    UNION ALL
    SELECT ut_position + 1, json_insert(ut_data, '$[#]', (0))
    FROM ut_fill WHERE ut_position < (100)
  ), ut_walk(ut_pass, ut_cursor, ut_data, ut_active) AS (
    SELECT (1), (0), ut_data, 0 FROM ut_fill WHERE ut_position = (100)
    UNION ALL
    SELECT
      CASE WHEN ut_active = 1 AND NOT (ut_cursor < 100) THEN ut_pass + 1 ELSE ut_pass END,
      CASE WHEN ut_active = 0 THEN (ut_pass - 1) WHEN (ut_cursor < 100) THEN (ut_cursor + ut_pass) ELSE ut_cursor END,
      CASE WHEN ut_active = 1 AND (ut_cursor < 100)
        THEN json_set(ut_data, printf('$[%d]', ut_cursor), (1 - json_extract(ut_data, printf('$[%d]', ut_cursor))))
        ELSE ut_data END,
      CASE WHEN ut_active = 0 OR (ut_cursor < 100) THEN 1 ELSE 0 END
    FROM ut_walk WHERE ut_pass < (101)
  ), ut_scan(ut_index, ut_data) AS (
    SELECT (0), ut_data FROM ut_walk WHERE ut_pass >= (101) AND (0) < (100)
    UNION ALL
    SELECT ut_index + 1, ut_data FROM ut_scan WHERE ut_index + 1 < (100)
  )
SELECT (ut_index + 1) FROM ut_scan
WHERE (json_extract(ut_data, printf('$[%d]', ut_index)) = 1)
ORDER BY ut_index ASC;
