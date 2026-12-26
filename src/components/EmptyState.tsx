import styled from 'styled-components';

const Box = styled.div`
  border: 1px dashed #374151;
  border-radius: 0.75rem;
  padding: 2.5rem 1.5rem;
  text-align: center;
  color: #9ca3af;
`;

const Heading = styled.p`
  margin: 0 0 0.375rem;
  color: #e5e7eb;
  font-weight: 600;
  font-size: 1.0625rem;
`;

const Body = styled.div`
  font-size: 0.9375rem;

  a {
    color: #a5b4fc;
  }
`;

const EmptyState: React.FC<{ title: string; children?: React.ReactNode }> = ({ title, children }) => (
  <Box>
    <Heading>{title}</Heading>
    {children && <Body>{children}</Body>}
  </Box>
);

export default EmptyState;
