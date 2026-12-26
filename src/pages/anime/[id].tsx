import type { GetServerSideProps } from 'next';
import AnimeDetailsPage from '../../views/AnimeDetailsPage';
import { getAnimeDetail, parsePositiveInt } from '../../server/queries';
import { setPublicCache } from '../../server/cache';
import type { AnimeDetail } from '../../types';

interface Props {
  anime: AnimeDetail;
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ params, res }) => {
  const id = parsePositiveInt(params?.id);
  const anime = id ? await getAnimeDetail(id) : null;
  if (!anime) return { notFound: true };

  setPublicCache(res, 120);
  return { props: { anime } };
};

export default function AnimeDetailsRoute({ anime }: Props) {
  return <AnimeDetailsPage key={anime.id} anime={anime} />;
}
