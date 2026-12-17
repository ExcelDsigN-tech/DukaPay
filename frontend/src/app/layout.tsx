import type { Metadata } from "next";
import localFont from "next/font/local";
import "./[locale]/globals.css";
import { StaleServiceWorkerCleanup } from "./components/dev/StaleServiceWorkerCleanup";
import { NextIntlClientProvider } from "next-intl";
import { getLocale } from "next-intl/server";
import { THEME_STORAGE_KEY } from "./lib/theme";
import { headers } from "next/headers";
import { getSiteUrl } from "./lib/metadata";
// app/page.tsx  (no 'use client' here)
import dynamic from 'next/dynamic'
import { Hero } from '@/components/Hero'          // server component, pure markup

const BelowFold = dynamic(() => import('@/components/BelowFold'))      // code-split
const Wallet = dynamic(() => import('@/components/WalletButton'), { ssr: false })

export default function Page() {
  return (
    <>
      <Hero />
      <BelowFold />
      <Wallet />
    </>
  )
}

// Self-hosted (latin subset) so builds don't depend on fonts.googleapis.com.
// Trimmed to the weights the site uses (Geist 400-700, Sora 600-700) and, for Sora, to Latin-1
// plus common punctuation, so less font loads before the first paint (issue #966).
// Licences: src/app/fonts/OFL-*.txt
const geistSans = localFont({
  src: "./fonts/Geist-Variable.woff2",
  variable: "--font-geist-sans",
  weight: "400 700",
});

const geistMono = localFont({
  src: "./fonts/GeistMono-Variable.woff2",
  variable: "--font-geist-mono",
  weight: "400 700",
});

const sora = localFont({
  src: "./fonts/Sora-Variable.woff2",
  variable: "--font-sora",
  weight: "600 700",
});

export const metadata: Metadata = {
  metadataBase: getSiteUrl(),
  title: "DukaPay - On-Chain Agent Banking",
  description:
    "Turn the corner shop into a bank branch. DukaPay is an open, auditable agent banking network on Stellar, where agents cash in and out against on-chain solvency, backing cross-border remittances and micro-loans.",
};


export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const locale = await getLocale();

  // Await headers() in Next.js 15+
  const headersList = await headers();
  const nonce = headersList.get("x-nonce") || undefined;

  return (
    <html lang={locale} suppressHydrationWarning>
      <head>
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `(function(){try{var root=document.documentElement;var stored=localStorage.getItem("${THEME_STORAGE_KEY}");if(stored!=="dark"&&stored!=="light"){var resolved=matchMedia("(prefers-color-scheme: dark)").matches?"dark":"light";root.dataset.theme="system";root.classList.toggle("dark",resolved==="dark");}else{root.dataset.theme=stored;root.classList.toggle("dark",stored==="dark");}}catch(e){}})()`,
          }}
        />
      </head>
      <body className={`${geistSans.variable} ${geistMono.variable} ${sora.variable} antialiased`}>
        {/* No client messages or app providers here: each route ships only what its browser
            code uses, so the landing page paints without them (issue #966). App routes get
            both from the (app) layout. */}
        <NextIntlClientProvider locale={locale} messages={{}}>
          {children}
          <StaleServiceWorkerCleanup />
        </NextIntlClientProvider>
      </body>
    </html>
  );
}
