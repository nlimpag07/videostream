import Link from 'next/link';
import styled from 'styled-components';
import Seo from '../components/Seo';

const Wrapper = styled.div`
  text-align: center;
  padding: 4rem 1rem;
`;

const Code = styled.p`
  margin: 0;
  font-size: 3.5rem;
  font-weight: 800;
  color: #6366f1;
`;

const Title = styled.h1`
  margin: 0.25rem 0 0.5rem;
  font-size: 1.5rem;
`;

const Text = styled.p`
  color: #9ca3af;
  margin: 0 0 1.5rem;
`;

const HomeLink = styled(Link)`
  display: inline-block;
  padding: 0.625rem 1.125rem;
  border-radius: 0.5rem;
  background: #6366f1;
  color: #fff;
  font-weight: 600;
  text-decoration: none;

  &:hover {
    background: #4f46e5;
  }
`;

export default function NotFoundPage() {
  return (
    <Wrapper>
      <Seo title="Page not found" />
      <Code>404</Code>
      <Title>We couldn&apos;t find that page</Title>
      <Text>The title or episode may have been removed, or the link is wrong.</Text>
      <HomeLink href="/">Browse latest releases</HomeLink>
    </Wrapper>
  );
}
