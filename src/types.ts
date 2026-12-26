// Shared shapes passed from the server (getServerSideProps / API routes) to views.
// Keep these JSON-serializable: no Date objects.

export interface AnimeSummary {
  id: number;
  name: string;
  image: string | null;
}

export interface Pagination {
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
}

export interface AnimeListResult {
  items: AnimeSummary[];
  pagination: Pagination;
}

export interface EpisodeSummary {
  id: number;
  episodeTitle: string;
  episodeNumber: number | null;
}

export interface AnimeDetail extends AnimeSummary {
  description: string | null;
  status: string | null;
  genres: string[];
  episodes: EpisodeSummary[];
}

/** A playable option for the episode player. */
export interface PlayerSource {
  /** Stable key used to remember the viewer's preferred mirror. */
  key: string;
  label: string;
  url: string;
}

export interface EpisodeDetail {
  id: number;
  episodeTitle: string;
  episodeNumber: number | null;
  anime: AnimeSummary;
  sources: PlayerSource[];
  prev: EpisodeSummary | null;
  next: EpisodeSummary | null;
  /** 1-based position within the anime's episode list. */
  position: number;
  totalEpisodes: number;
}
