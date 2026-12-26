import type { GetServerSideProps } from 'next';
import HomePage from '../views/HomePage';
import { listAnimes, parsePositiveInt } from '../server/queries';
import { setPublicCache } from '../server/cache';
import type { AnimeListResult } from '../types';

interface Props {
  data: AnimeListResult;
  q: string;
}

export const getServerSideProps: GetServerSideProps<Props> = async ({ query, res }) => {
  const page = parsePositiveInt(query.page) ?? 1;
  const q = typeof query.q === 'string' ? query.q.trim().slice(0, 100) : '';

  const data = await listAnimes({ page, pageSize: 20, q });
  setPublicCache(res, 60);
  return { props: { data, q } };
};

export default function IndexPage(props: Props) {
  return <HomePage {...props} />;
}
