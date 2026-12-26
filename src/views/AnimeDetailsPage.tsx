import React, { useState } from 'react';
import styled from 'styled-components';
import Link from 'next/link';
import EmptyState from '../components/EmptyState';
import Seo from '../components/Seo';
import type { AnimeDetail, EpisodeSummary } from '../types';

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2rem;
`;

const BackLink = styled(Link)`
  color: #a5b4fc;
  text-decoration: none;
  font-size: 0.875rem;

  &:hover {
    text-decoration: underline;
  }
`;

const TopSection = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.5rem;

  @media (min-width: 640px) {
    flex-direction: row;
    align-items: flex-start;
  }
`;

const Poster = styled.img`
  width: 12rem;
  height: 16rem;
  flex-shrink: 0;
  object-fit: cover;
  border-radius: 0.75rem;
  border: 1px solid #1f2937;
  background: #111827;
`;

const Info = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.75rem;
`;

const Title = styled.h1`
  font-size: 1.875rem;
  font-weight: 700;
  margin: 0;
  line-height: 1.2;
`;

const Meta = styled.p`
  color: #9ca3af;
  margin: 0;
`;

const PrimaryButton = styled(Link)`
  align-self: flex-start;
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  padding: 0.625rem 1.125rem;
  border-radius: 0.5rem;
  background: #6366f1;
  color: #fff;
  font-weight: 600;
  text-decoration: none;
  transition: background-color 0.15s ease;

  &:hover {
    background: #4f46e5;
  }
`;

const Tags = styled.ul`
  list-style: none;
  padding: 0;
  margin: 0;
  display: flex;
  flex-wrap: wrap;
  gap: 0.375rem;
`;

const Tag = styled.li<{ $accent?: boolean }>`
  padding: 0.125rem 0.625rem;
  border-radius: 9999px;
  font-size: 0.75rem;
  border: 1px solid ${(p) => (p.$accent ? '#6366f1' : '#374151')};
  color: ${(p) => (p.$accent ? '#c7d2fe' : '#d1d5db')};
  background: ${(p) => (p.$accent ? 'rgba(99, 102, 241, 0.15)' : 'transparent')};
`;

const Synopsis = styled.p`
  margin: 0;
  color: #d1d5db;
  max-width: 48rem;
  white-space: pre-line;
`;

const Actions = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`;

const SecondaryButton = styled(Link)`
  display: inline-flex;
  align-items: center;
  padding: 0.625rem 1.125rem;
  border-radius: 0.5rem;
  border: 1px solid #374151;
  color: #e5e7eb;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    border-color: #6366f1;
  }
`;

const EpisodesTitle = styled.h2`
  font-size: 1.25rem;
  font-weight: 600;
  margin: 0 0 0.75rem;
`;

const EpisodeList = styled.ol`
  list-style: none;
  padding: 0;
  margin: 0;
  display: grid;
  grid-template-columns: repeat(auto-fill, minmax(14rem, 1fr));
  gap: 0.5rem;
`;

const EpisodeItemLink = styled(Link)`
  display: flex;
  gap: 0.625rem;
  align-items: baseline;
  padding: 0.625rem 0.75rem;
  border-radius: 0.5rem;
  border: 1px solid #1f2937;
  text-decoration: none;
  color: inherit;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #6366f1;
    background-color: #030712;
  }
`;

const EpisodeNumber = styled.span`
  color: #6b7280;
  font-variant-numeric: tabular-nums;
  font-size: 0.8125rem;
  min-width: 1.75rem;
`;

const episodeLabel = (ep: EpisodeSummary, fallback: number) =>
  `Episode ${ep.episodeNumber ?? fallback}`;

const AnimeDetailsPage: React.FC<{ anime: AnimeDetail }> = ({ anime }) => {
  const [posterBroken, setPosterBroken] = useState(false);
  const count = anime.episodes.length;
  const first = anime.episodes[0];
  const latest = anime.episodes[count - 1];

  return (
    <Container>
      <Seo
        title={anime.name}
        description={`Watch ${anime.name}${count ? ` — ${count} episode${count === 1 ? '' : 's'}` : ''}.`}
        image={anime.image}
      />
      <div>
        <BackLink href="/">← All titles</BackLink>
      </div>
      <TopSection>
        {anime.image && !posterBroken && (
          <Poster src={anime.image} alt={`${anime.name} poster`} onError={() => setPosterBroken(true)} />
        )}
        <Info>
          <Title>{anime.name}</Title>
          <Meta>
            {count} {count === 1 ? 'episode' : 'episodes'}
          </Meta>
          {(anime.status || anime.genres.length > 0) && (
            <Tags aria-label="Status and genres">
              {anime.status && <Tag $accent>{anime.status}</Tag>}
              {anime.genres.map((g) => (
                <Tag key={g}>{g}</Tag>
              ))}
            </Tags>
          )}
          {anime.description && <Synopsis>{anime.description}</Synopsis>}
          {first && (
            <Actions>
              <PrimaryButton href={`/episode/${first.id}`}>▶ Start watching</PrimaryButton>
              {latest && latest.id !== first.id && (
                <SecondaryButton href={`/episode/${latest.id}`}>
                  Latest: {episodeLabel(latest, count)}
                </SecondaryButton>
              )}
            </Actions>
          )}
        </Info>
      </TopSection>
      <section aria-labelledby="episodes-heading">
        <EpisodesTitle id="episodes-heading">Episodes</EpisodesTitle>
        {count > 0 ? (
          <EpisodeList>
            {anime.episodes.map((ep, i) => (
              <li key={ep.id}>
                <EpisodeItemLink href={`/episode/${ep.id}`}>
                  <EpisodeNumber>{ep.episodeNumber ?? i + 1}</EpisodeNumber>
                  <span>{ep.episodeTitle}</span>
                </EpisodeItemLink>
              </li>
            ))}
          </EpisodeList>
        ) : (
          <EmptyState title="No episodes yet">
            Episodes for this title haven&apos;t been imported. Check back later.
          </EmptyState>
        )}
      </section>
    </Container>
  );
};

export default AnimeDetailsPage;
