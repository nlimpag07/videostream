import React from 'react';
import Link from 'next/link';
import styled from 'styled-components';
import AnimeCard from '../components/AnimeCard';
import EmptyState from '../components/EmptyState';
import Pagination from '../components/Pagination';
import Seo from '../components/Seo';
import type { AnimeListResult } from '../types';

interface Props {
  data: AnimeListResult;
  q: string;
}

const TitleRow = styled.div`
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: 0.5rem;
  margin-bottom: 1rem;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 600;
  margin: 0;
`;

const Count = styled.span`
  color: #9ca3af;
  font-size: 0.875rem;

  a {
    color: #a5b4fc;
    margin-left: 0.5rem;
  }
`;

const Grid = styled.div`
  display: grid;
  grid-template-columns: repeat(2, minmax(0, 1fr));
  gap: 1rem;

  @media (min-width: 640px) {
    grid-template-columns: repeat(3, minmax(0, 1fr));
  }

  @media (min-width: 768px) {
    grid-template-columns: repeat(4, minmax(0, 1fr));
  }

  @media (min-width: 1024px) {
    grid-template-columns: repeat(5, minmax(0, 1fr));
  }
`;

const PaginationWrapper = styled.div`
  margin-top: 2rem;
`;

const HomePage: React.FC<Props> = ({ data, q }) => {
  const { items, pagination } = data;
  const { page, totalPages, total } = pagination;

  const hrefFor = (p: number) => ({
    pathname: '/',
    query: { ...(q ? { q } : {}), ...(p > 1 ? { page: String(p) } : {}) },
  });

  const heading = q ? `Results for “${q}”` : 'Latest releases';
  const pageSuffix = page > 1 ? ` · Page ${page}` : '';

  return (
    <>
      <Seo title={q ? `Search: ${q}` : page > 1 ? `Latest releases${pageSuffix}` : undefined} />
      <TitleRow>
        <Title>{heading}</Title>
        {total > 0 && (
          <Count>
            {total.toLocaleString()} {total === 1 ? 'title' : 'titles'}
            {totalPages > 1 && ` · Page ${page} of ${totalPages}`}
            {q && <Link href="/">Clear search</Link>}
          </Count>
        )}
      </TitleRow>

      {items.length > 0 ? (
        <Grid>
          {items.map((anime, i) => (
            <AnimeCard key={anime.id} anime={anime} priority={i < 5} />
          ))}
        </Grid>
      ) : q ? (
        <EmptyState title={`No titles match “${q}”`}>
          Try a shorter or different search, or <Link href="/">browse the latest releases</Link>.
        </EmptyState>
      ) : total > 0 ? (
        <EmptyState title="This page is empty">
          <Link href={hrefFor(1)}>Go back to page 1</Link>
        </EmptyState>
      ) : (
        <EmptyState title="Nothing here yet">
          The catalogue is empty. Run the importer to add titles.
        </EmptyState>
      )}

      <PaginationWrapper>
        <Pagination page={page} totalPages={totalPages} hrefFor={hrefFor} />
      </PaginationWrapper>
    </>
  );
};

export default HomePage;
