import './globals.css'
import { Providers } from './providers'
import MetaPixel, { META_PIXEL_ID } from '../components/MetaPixel'

// Fonts are loaded via <link> below (not next/font) so the production build
// never depends on fetching Google Fonts at build time — that fetch is what
// intermittently broke Vercel builds in the font loader.

const siteUrl =
  process.env.NEXT_PUBLIC_SITE_URL ||
  (process.env.NEXT_PUBLIC_API_URL
    ? new URL(process.env.NEXT_PUBLIC_API_URL).origin
    : 'http://localhost:3000');

export const metadata = {
  title: 'SAVANT | Premium Leather Bags',
  description: 'Discover premium leather bags crafted with precision and timeless design.',
  metadataBase: new URL(siteUrl),
  openGraph: {
    title: 'SAVANT | Premium Leather Bags',
    description: 'Discover premium leather bags crafted with precision and timeless design.',
    type: 'website',
  },
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
}

export default function RootLayout({ children }) {
  return (
    <html lang="en" suppressHydrationWarning>
      <head>
        <link rel="icon" href="/favicon.ico" />
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preconnect" href="https://res.cloudinary.com" />
        <link
          href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700;800&family=Poppins:wght@400;500;600;700;800&family=Cormorant+Garamond:ital,wght@0,400;0,500;0,600;1,400;1,500;1,600&display=swap"
          rel="stylesheet"
        />
      </head>
      <body className="font-sans bg-neutral-50 text-neutral-900 antialiased  ">
        <Providers>{children}</Providers>
        {/* Meta Pixel: base snippet + PageView on client-side navigations */}
        <MetaPixel />
        <noscript>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          <img
            height="1"
            width="1"
            style={{ display: 'none' }}
            src={`https://www.facebook.com/tr?id=${META_PIXEL_ID}&ev=PageView&noscript=1`}
            alt=""
          />
        </noscript>
      </body>
    </html>
  )
}
