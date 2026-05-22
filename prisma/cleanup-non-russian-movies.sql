UPDATE "Session"
SET "finalMovieId" = NULL
WHERE "finalMovieId" IN (
  SELECT "id"
  FROM "Movie"
  WHERE "title" !~ '[А-Яа-яЁё]'
);

DELETE FROM "Movie"
WHERE "title" !~ '[А-Яа-яЁё]';
