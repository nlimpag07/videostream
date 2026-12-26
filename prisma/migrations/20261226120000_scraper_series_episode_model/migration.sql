-- Scraper data model: Anime = series, Episode = episode post, Source = per-episode mirror.
-- Non-destructive for Anime rows. Legacy Anime rows that are really episode posts
-- are cleaned up separately (see prisma/cleanup/legacy-episode-anime.sql).

-- Episodes are now identified by their page URL instead of (animeId, title).
DROP INDEX "Episode_animeId_episodeTitle_key";

-- AlterTable
ALTER TABLE "Anime" ADD COLUMN     "description" TEXT,
ADD COLUMN     "genres" TEXT[] DEFAULT ARRAY[]::TEXT[],
ADD COLUMN     "lastScrapedAt" TIMESTAMP(3),
ADD COLUMN     "latestEpisodeAt" TIMESTAMP(3),
ADD COLUMN     "status" TEXT,
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- The old "streamUrl" already held the episode page URL, so keep the data.
ALTER TABLE "Episode" RENAME COLUMN "streamUrl" TO "sourceUrl";

ALTER TABLE "Episode" ADD COLUMN     "episodeNumber" DOUBLE PRECISION,
ADD COLUMN     "releasedAt" TIMESTAMP(3),
ADD COLUMN     "scrapedAt" TIMESTAMP(3),
ADD COLUMN     "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP;

-- The old scraper could store the same episode URL under several series.
-- Keep the lowest id per URL so the unique index can be created
-- (sources of removed duplicates cascade; everything here is re-scrapable).
DELETE FROM "Episode" e
USING "Episode" keeper
WHERE e."sourceUrl" = keeper."sourceUrl"
  AND e.id > keeper.id;

-- AlterTable
ALTER TABLE "Source" ADD COLUMN     "embedUrl" TEXT,
ADD COLUMN     "position" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX "Anime_latestEpisodeAt_idx" ON "Anime"("latestEpisodeAt");

-- CreateIndex
CREATE UNIQUE INDEX "Episode_sourceUrl_key" ON "Episode"("sourceUrl");

-- CreateIndex
CREATE INDEX "Episode_animeId_episodeNumber_idx" ON "Episode"("animeId", "episodeNumber");
