import { useState, type FormEvent } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/router';
import styled from 'styled-components';
import RouteProgress from './RouteProgress';
import { SITE_NAME } from './Seo';

const Header = styled.header`
  position: sticky;
  top: 0;
  z-index: 50;
  background: rgba(2, 6, 23, 0.85);
  backdrop-filter: blur(8px);
  border-bottom: 1px solid #1f2937;
`;

const HeaderInner = styled.div`
  max-width: 1200px;
  margin: 0 auto;
  padding: 0.75rem 1rem;
  display: flex;
  align-items: center;
  gap: 1rem;
`;

const Logo = styled(Link)`
  display: inline-flex;
  align-items: center;
  gap: 0.5rem;
  font-weight: 700;
  font-size: 1.125rem;
  color: #f9fafb;
  text-decoration: none;
  white-space: nowrap;

  &:focus-visible {
    outline: 2px solid #6366f1;
    outline-offset: 4px;
    border-radius: 4px;
  }
`;

const LogoMark = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 1.75rem;
  height: 1.75rem;
  border-radius: 0.5rem;
  background: #6366f1;
  font-size: 0.75rem;
`;

const SearchForm = styled.form`
  margin-left: auto;
  flex: 1;
  max-width: 22rem;
`;

const SearchInput = styled.input`
  width: 100%;
  padding: 0.5rem 0.875rem;
  border-radius: 9999px;
  border: 1px solid #374151;
  background: #0f172a;
  color: #f9fafb;
  font-size: 0.875rem;

  &::placeholder {
    color: #6b7280;
  }

  &:focus {
    outline: none;
    border-color: #6366f1;
    box-shadow: 0 0 0 3px rgba(99, 102, 241, 0.25);
  }
`;

const Main = styled.main`
  max-width: 1200px;
  margin: 0 auto;
  padding: 1.5rem 1rem 3rem;
  min-height: calc(100vh - 8rem);
`;

const Footer = styled.footer`
  border-top: 1px solid #1f2937;
  color: #6b7280;
  font-size: 0.8125rem;
  text-align: center;
  padding: 1.25rem 1rem;
`;

const VisuallyHidden = styled.label`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  white-space: nowrap;
`;

const SearchBox: React.FC<{ initial: string }> = ({ initial }) => {
  const router = useRouter();
  const [value, setValue] = useState(initial);

  const onSubmit = (e: FormEvent) => {
    e.preventDefault();
    const q = value.trim();
    router.push(q ? { pathname: '/', query: { q } } : '/');
  };

  // Plain GET form still works if JavaScript hasn't loaded yet.
  return (
    <SearchForm role="search" action="/" method="get" onSubmit={onSubmit}>
      <VisuallyHidden htmlFor="site-search">Search titles</VisuallyHidden>
      <SearchInput
        id="site-search"
        type="search"
        name="q"
        placeholder="Search titles…"
        value={value}
        onChange={(e) => setValue(e.target.value)}
        autoComplete="off"
      />
    </SearchForm>
  );
};

const Layout: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const router = useRouter();
  const q = router.pathname === '/' && typeof router.query.q === 'string' ? router.query.q : '';

  return (
    <>
      <RouteProgress />
      <Header>
        <HeaderInner>
          <Logo href="/" aria-label={`${SITE_NAME} home`}>
            <LogoMark aria-hidden>▶</LogoMark>
            {SITE_NAME}
          </Logo>
          {/* Re-mount when the query changes so the box mirrors the URL. */}
          <SearchBox key={q} initial={q} />
        </HeaderInner>
      </Header>
      <Main>{children}</Main>
      <Footer>{SITE_NAME}</Footer>
    </>
  );
};

export default Layout;
