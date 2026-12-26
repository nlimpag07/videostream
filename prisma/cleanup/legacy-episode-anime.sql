-- One-off cleanup: remove legacy Anime rows created by the old RSS scraper.
--
-- The old scraper saved every episode post as an Anime (sourceUrl like
-- https://luciferdonghua.in/<series>-episode-54-lucifer-donghua/). Real series
-- live under /anime/<slug>/. This deletes the legacy rows; their episodes and
-- sources cascade. All of it is re-created by the new scraper.
--
-- NOT run by `prisma migrate`. Run it manually, once, after the new scraper has
-- populated real series:
--   npx prisma db execute --file prisma/cleanup/legacy-episode-anime.sql
--
-- Preview first:
--   SELECT count(*) FROM "Anime" WHERE "sourceUrl" NOT LIKE '%/anime/%';

DELETE FROM "Anime"
WHERE "sourceUrl" NOT LIKE '%/anime/%';
