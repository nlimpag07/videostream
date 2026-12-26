import React, { useState, useSyncExternalStore } from 'react';
import styled, { css } from 'styled-components';
import Link from 'next/link';
import dynamic from 'next/dynamic';
import EmptyState from '../components/EmptyState';
import Seo from '../components/Seo';
import type { EpisodeDetail, PlayerSource } from '../types';

// react-player touches browser APIs, so only load it on the client.
const ReactPlayer = dynamic(() => import('react-player'), { ssr: false });

const DIRECT_MEDIA = /\.(mp4|m3u8|webm|ogg)(\?|#|$)/i;

// ---- Remembered mirror preference (shared across episodes) ----------------

const PREF_KEY = 'videostream:preferredMirror';
const PREF_EVENT = 'videostream:preference';

function subscribe(onChange: () => void) {
  window.addEventListener('storage', onChange);
  window.addEventListener(PREF_EVENT, onChange);
  return () => {
    window.removeEventListener('storage', onChange);
    window.removeEventListener(PREF_EVENT, onChange);
  };
}

function readPreference(): string | null {
  try {
    return window.localStorage.getItem(PREF_KEY);
  } catch {
    return null;
  }
}

function savePreference(key: string) {
  try {
    window.localStorage.setItem(PREF_KEY, key);
    window.dispatchEvent(new Event(PREF_EVENT));
  } catch {
    // Storage unavailable (private mode, quota): ignore.
  }
}

// ---- Styles ---------------------------------------------------------------

const Container = styled.div`
  display: flex;
  flex-direction: column;
  gap: 1.25rem;
`;

const Breadcrumb = styled(Link)`
  color: #a5b4fc;
  text-decoration: none;
  font-size: 0.875rem;

  &:hover {
    text-decoration: underline;
  }
`;

const Heading = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.25rem;
`;

const Eyebrow = styled.span`
  color: #9ca3af;
  font-size: 0.8125rem;
  text-transform: uppercase;
  letter-spacing: 0.06em;
`;

const Title = styled.h1`
  font-size: 1.5rem;
  font-weight: 700;
  margin: 0;
  line-height: 1.25;
`;

const PlayerWrapper = styled.div`
  position: relative;
  width: 100%;
  padding-top: 56.25%;
  background-color: #000;
  border-radius: 0.75rem;
  overflow: hidden;

  & > * {
    position: absolute !important;
    inset: 0;
    width: 100% !important;
    height: 100% !important;
  }
`;

const Iframe = styled.iframe`
  border: 0;
`;

const Toolbar = styled.div`
  display: flex;
  flex-direction: column;
  gap: 0.5rem;
`;

const ToolbarLabel = styled.span`
  color: #9ca3af;
  font-size: 0.8125rem;
`;

const Chips = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: 0.5rem;
`;

const Chip = styled.button<{ $active: boolean }>`
  display: inline-flex;
  align-items: center;
  padding: 0.375rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid #1f2937;
  background-color: #020617;
  color: #e5e7eb;
  font-size: 0.875rem;
  cursor: pointer;
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #6366f1;
  }

  ${(p) =>
    p.$active &&
    css`
      border-color: #6366f1;
      background-color: rgba(99, 102, 241, 0.18);
      color: #fff;
    `}
`;

const Hint = styled.p`
  margin: 0;
  color: #6b7280;
  font-size: 0.8125rem;

  button {
    background: none;
    border: 0;
    padding: 0;
    color: #a5b4fc;
    font: inherit;
    cursor: pointer;
    text-decoration: underline;
  }
`;

const EpisodeNav = styled.nav`
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 0.75rem;
`;

const NavLink = styled(Link)<{ $align: 'start' | 'end' }>`
  display: flex;
  flex-direction: column;
  gap: 0.125rem;
  padding: 0.75rem 1rem;
  border-radius: 0.5rem;
  border: 1px solid #1f2937;
  text-decoration: none;
  color: inherit;
  text-align: ${(p) => (p.$align === 'end' ? 'right' : 'left')};
  grid-column: ${(p) => (p.$align === 'end' ? 2 : 1)};
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #6366f1;
    background-color: #030712;
  }

  small {
    color: #9ca3af;
    font-size: 0.75rem;
  }

  span {
    overflow: hidden;
    text-overflow: ellipsis;
    white-space: nowrap;
  }
`;

// ---- Component ------------------------------------------------------------

const Player: React.FC<{ source: PlayerSource; title: string }> = ({ source, title }) =>
  DIRECT_MEDIA.test(source.url) ? (
    <ReactPlayer src={source.url} controls playing width="100%" height="100%" />
  ) : (
    <Iframe
      key={source.url}
      src={source.url}
      title={`${title} — ${source.label}`}
      allow="autoplay; fullscreen; encrypted-media; picture-in-picture"
      allowFullScreen
    />
  );

const EpisodeStreamPage: React.FC<{ episode: EpisodeDetail }> = ({ episode }) => {
  const { anime, sources, prev, next, position, totalEpisodes } = episode;
  const preferred = useSyncExternalStore(subscribe, readPreference, () => null);
  const [picked, setPicked] = useState<string | null>(null);

  const activeKey =
    [picked, preferred].find((k) => k && sources.some((s) => s.key === k)) ?? sources[0]?.key;
  const activeIndex = Math.max(
    0,
    sources.findIndex((s) => s.key === activeKey)
  );
  const active = sources[activeIndex];

  const choose = (key: string) => {
    setPicked(key);
    savePreference(key);
  };
  const tryNext = () => choose(sources[(activeIndex + 1) % sources.length].key);

  return (
    <Container>
      <Seo
        title={`${episode.episodeTitle} — ${anime.name}`}
        description={`Watch ${episode.episodeTitle} of ${anime.name}.`}
        image={anime.image}
      />
      <div>
        <Breadcrumb href={`/anime/${anime.id}`}>← {anime.name}</Breadcrumb>
      </div>

      <Heading>
        <Eyebrow>
          Now playing{totalEpisodes > 0 && ` · Episode ${episode.episodeNumber ?? position} of ${totalEpisodes}`}
        </Eyebrow>
        <Title>{episode.episodeTitle}</Title>
      </Heading>

      {active ? (
        <>
          <PlayerWrapper>
            <Player source={active} title={episode.episodeTitle} />
          </PlayerWrapper>

          {sources.length > 1 && (
            <Toolbar>
              <ToolbarLabel id="mirror-label">Mirror</ToolbarLabel>
              <Chips role="group" aria-labelledby="mirror-label">
                {sources.map((s) => (
                  <Chip
                    key={s.key}
                    type="button"
                    $active={s.key === active.key}
                    aria-pressed={s.key === active.key}
                    onClick={() => choose(s.key)}
                  >
                    {s.label}
                  </Chip>
                ))}
              </Chips>
              <Hint>
                Video not loading? <button onClick={tryNext}>Try the next mirror</button>. Your choice
                is remembered for other episodes.
              </Hint>
            </Toolbar>
          )}
        </>
      ) : (
        <EmptyState title="No playable sources for this episode">
          We couldn&apos;t find a working stream. Try again later or pick another episode.
        </EmptyState>
      )}

      {(prev || next) && (
        <EpisodeNav aria-label="Episode navigation">
          {prev && (
            <NavLink href={`/episode/${prev.id}`} $align="start" rel="prev">
              <small>← Previous</small>
              <span>{prev.episodeTitle}</span>
            </NavLink>
          )}
          {next && (
            <NavLink href={`/episode/${next.id}`} $align="end" rel="next">
              <small>Next →</small>
              <span>{next.episodeTitle}</span>
            </NavLink>
          )}
        </EpisodeNav>
      )}
    </Container>
  );
};

export default EpisodeStreamPage;
