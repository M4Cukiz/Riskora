import { Helmet } from 'react-helmet-async';

const SITE_NAME = 'Riskora';
const SITE_URL = 'https://riskora.dna-trust.com';
const DEFAULT_IMAGE = `${SITE_URL}/logo.png`;

interface SEOProps {
  title?: string;
  description?: string;
  keywords?: string;
  image?: string;
  url?: string;
  type?: 'website' | 'article';
  noIndex?: boolean;
}

export function SEO({
  title,
  description = 'Professional TPRM platform for the assessment and management of third-party supplier risk — GRC, cybersecurity, ISO 27001.',
  keywords = 'TPRM, GRC, cybersecurity, supplier risk, supplier assessment, compliance, ISO 27001, SOC 2, third party, Riskora, DNA Trust',
  image = DEFAULT_IMAGE,
  url = SITE_URL,
  type = 'website',
  noIndex = false,
}: SEOProps) {
  const fullTitle = title ? `${title} — ${SITE_NAME}` : `${SITE_NAME} · Plateforme TPRM & GRC`;

  return (
    <Helmet>
      {/* Primary */}
      <title>{fullTitle}</title>
      <meta name="description" content={description} />
      <meta name="keywords" content={keywords} />
      <meta name="author" content="DNA Trust" />
      <link rel="canonical" href={url} />
      {noIndex && <meta name="robots" content="noindex, nofollow" />}

      {/* Open Graph */}
      <meta property="og:type" content={type} />
      <meta property="og:site_name" content={SITE_NAME} />
      <meta property="og:title" content={fullTitle} />
      <meta property="og:description" content={description} />
      <meta property="og:image" content={image} />
      <meta property="og:url" content={url} />
      <meta property="og:locale" content="en_US" />

      {/* Twitter Card */}
      <meta name="twitter:card" content="summary_large_image" />
      <meta name="twitter:title" content={fullTitle} />
      <meta name="twitter:description" content={description} />
      <meta name="twitter:image" content={image} />

      {/* Structured data — SoftwareApplication */}
      <script type="application/ld+json">{JSON.stringify({
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: SITE_NAME,
        url: SITE_URL,
        description: 'Professional TPRM platform for the assessment and management of third-party supplier risk.',
        applicationCategory: 'BusinessApplication',
        operatingSystem: 'Web',
        offers: {
          '@type': 'Offer',
          price: '0',
          priceCurrency: 'EUR',
          description: 'Contact us for a personalized quote.',
        },
        creator: {
          '@type': 'Organization',
          name: 'DNA Trust',
          url: 'https://dna-trust.com',
        },
        inLanguage: 'en-US',
        keywords: 'TPRM, GRC, cybersecurity, supplier risk, ISO 27001',
      })}</script>
    </Helmet>
  );
}
