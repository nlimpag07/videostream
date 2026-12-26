import Head from 'next/head';

export const SITE_NAME = 'VideoStream';

interface Props {
  title?: string;
  description?: string;
  image?: string | null;
}

const DEFAULT_DESCRIPTION = 'Browse and stream the latest donghua and anime episodes.';

const Seo: React.FC<Props> = ({ title, description = DEFAULT_DESCRIPTION, image }) => {
  const fullTitle = title ? `${title} · ${SITE_NAME}` : SITE_NAME;
  return (
    <Head>
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:type" content="website" />
      {image && <meta property="og:image" content={image} />}
      <meta name="twitter:card" content={image ? 'summary_large_image' : 'summary'} />
    </Head>
  );
};

export default Seo;
