import { useEffect, useState } from 'react';
import { useRouter } from 'next/router';
import styled, { keyframes } from 'styled-components';

const slide = keyframes`
  0% { transform: translateX(-100%); }
  100% { transform: translateX(250%); }
`;

const Track = styled.div`
  position: fixed;
  top: 0;
  left: 0;
  right: 0;
  height: 3px;
  overflow: hidden;
  z-index: 100;
  pointer-events: none;
`;

const Bar = styled.div`
  width: 40%;
  height: 100%;
  background: linear-gradient(90deg, transparent, #6366f1, #a5b4fc);
  animation: ${slide} 1s ease-in-out infinite;
`;

/** Thin top bar shown while a client-side navigation loads its server data. */
const RouteProgress: React.FC = () => {
  const router = useRouter();
  const [active, setActive] = useState(false);

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;
    const start = (url: string, { shallow }: { shallow: boolean }) => {
      if (shallow) return;
      // Skip the bar for near-instant navigations.
      timer = setTimeout(() => setActive(true), 120);
    };
    const done = () => {
      clearTimeout(timer);
      setActive(false);
    };
    router.events.on('routeChangeStart', start);
    router.events.on('routeChangeComplete', done);
    router.events.on('routeChangeError', done);
    return () => {
      clearTimeout(timer);
      router.events.off('routeChangeStart', start);
      router.events.off('routeChangeComplete', done);
      router.events.off('routeChangeError', done);
    };
  }, [router.events]);

  if (!active) return null;
  return (
    <Track role="progressbar" aria-label="Loading page">
      <Bar />
    </Track>
  );
};

export default RouteProgress;
