import React from 'react';
import Link from 'next/link';
import styled, { css } from 'styled-components';
import type { UrlObject } from 'url';

interface Props {
  page: number;
  totalPages: number;
  /** Build the URL for a given page so every page is a real, shareable link. */
  hrefFor: (page: number) => UrlObject | string;
}

const Nav = styled.nav`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: 0.375rem;
`;

const itemStyles = css`
  min-width: 2.25rem;
  padding: 0.375rem 0.75rem;
  border-radius: 0.375rem;
  border: 1px solid #374151;
  color: #e5e7eb;
  font-size: 0.875rem;
  text-align: center;
  text-decoration: none;
`;

const PageLink = styled(Link)<{ $current?: boolean }>`
  ${itemStyles}
  transition: border-color 0.15s ease, background-color 0.15s ease;

  &:hover {
    border-color: #6366f1;
    background-color: #030712;
  }

  ${(p) =>
    p.$current &&
    css`
      background-color: #6366f1;
      border-color: #6366f1;
      color: #fff;
      pointer-events: none;
    `}
`;

const Disabled = styled.span`
  ${itemStyles}
  opacity: 0.4;
  cursor: not-allowed;
`;

const Ellipsis = styled.span`
  color: #6b7280;
  padding: 0 0.25rem;
`;

/** Page numbers to show: first, last, and a window around the current page. */
function pageWindow(page: number, totalPages: number): (number | 'gap')[] {
  const pages = new Set([1, totalPages, page - 1, page, page + 1]);
  const sorted = [...pages].filter((p) => p >= 1 && p <= totalPages).sort((a, b) => a - b);
  const out: (number | 'gap')[] = [];
  sorted.forEach((p, i) => {
    if (i > 0 && p - sorted[i - 1] > 1) out.push('gap');
    out.push(p);
  });
  return out;
}

const Pagination: React.FC<Props> = ({ page, totalPages, hrefFor }) => {
  if (totalPages <= 1) return null;

  return (
    <Nav aria-label="Pagination">
      {page > 1 ? (
        <PageLink href={hrefFor(page - 1)} rel="prev">
          ← Prev
        </PageLink>
      ) : (
        <Disabled aria-disabled>← Prev</Disabled>
      )}
      {pageWindow(page, totalPages).map((p, i) =>
        p === 'gap' ? (
          <Ellipsis key={`gap-${i}`}>…</Ellipsis>
        ) : (
          <PageLink
            key={p}
            href={hrefFor(p)}
            $current={p === page}
            aria-current={p === page ? 'page' : undefined}
          >
            {p}
          </PageLink>
        )
      )}
      {page < totalPages ? (
        <PageLink href={hrefFor(page + 1)} rel="next">
          Next →
        </PageLink>
      ) : (
        <Disabled aria-disabled>Next →</Disabled>
      )}
    </Nav>
  );
};

export default Pagination;
