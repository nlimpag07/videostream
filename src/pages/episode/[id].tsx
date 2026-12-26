import type { GetServerSideProps } from 'next';
import EpisodeStreamPage from '../../views/EpisodeStreamPage';
import { getEpisodeDetail, parsePositiveInt } from '../../server/queries';
import { setPublicCache } from '../../server/cache';
import type { EpisodeDetail } from '../../types';

interface Props {
  episode: EpisodeDetail;
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  const id = parsePositiveInt(params?.id);
  const episode = id ? await getEpisodeDetail(id) : null;
  if (!episode) return { notFound: true };

  setPublicCache(res, 120);
  return { props: { episode } };
};

// Keyed by id so player state resets when moving between episodes.
export default function EpisodeRoute({ episode }: Props) {
  return <EpisodeStreamPage key={episode.id} episode={episode} />;
}
