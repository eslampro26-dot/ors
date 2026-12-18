import "./globals.css";
import SplashScreen from "@/components/SplashScreen";
import DataUnavailableNotice from "@/components/DataUnavailableNotice";
import LocaleProvider from "@/components/LocaleProvider";
import ServiceWorkerRegistrar from "@/components/ServiceWorkerRegistrar";
import ErrorBoundary from "@/components/ErrorBoundary";
import ToastProvider from "@/components/Toast";
import SkipToContent from "@/components/SkipToContent";
import { getSeoMetadata } from "@/lib/seo";
import { LanguageProvider } from "@/context/LanguageContext";
import { CurrencyProvider } from "@/context/CurrencyContext";
import { getServerCurrency } from "@/lib/serverRates";
import WhatsAppFloatingButton from "@/components/WhatsAppFloatingButton";
import AiChatWidget from "@/components/AiChatWidget";
import GlobalBackground from "@/components/GlobalBackground";

import InstallAppBanner from "@/components/InstallAppBanner";
import MainFooter from "@/components/MainFooter";

import { headers } from "next/headers";
import { getServerLocale } from "@/lib/serverLocale";

const RTL_LOCALES = ['ar'];

function getDirection(locale) {
  return RTL_LOCALES.includes(locale) ? 'rtl' : 'ltr';
}

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  minimumScale: 0.25,
  maximumScale: 5,
  userScalable: true,
};

export async function generateMetadata({ params }) {
  const locale = params?.locale || 'en';
  return getSeoMetadata(locale);
}

export default async function RootLayout({ children, params }) {
  // The chat only exists when the key is configured on the server. Read per
  // request so a new environment variable takes effect on the next deploy
  // without any code change.
  const chatEnabled = Boolean(process.env.GEMINI_API_KEY);
  const headersList = await headers();
  const nonce = headersList.get('x-nonce') || undefined;
  // The same cookie the server components read, so the client components (the
  // footer among them) render in the visitor's language from the first paint.
  const initialLocale = await getServerLocale();

  const locale = params?.locale || 'en';
  const dir = getDirection(locale);

  return (
    <html lang={locale} dir={dir} suppressHydrationWarning data-scroll-behavior="smooth">
      <head>
        <link rel="preconnect" href="https://fonts.googleapis.com" />
        <link rel="preconnect" href="https://fonts.gstatic.com" crossOrigin="anonymous" />
        <link rel="preload" as="image" href="/hero_bg.webp" fetchPriority="high" />
        <link rel="preload" as="image" href="/egypt_bg.webp" />
        <link href="https://fonts.googleapis.com/css2?family=Playfair+Display:ital,wght@0,400..800;1,400..800&family=Poppins:ital,wght@0,300;0,400;0,500;0,600;0,700;1,400&family=Tajawal:wght@300;400;500;700;800;900&display=swap" rel="stylesheet" />
        <meta name="viewport" content="width=device-width, initial-scale=1.0, minimum-scale=0.25, maximum-scale=5.0, user-scalable=yes" />
        <link rel="alternate" hrefLang="en" href="https://www.orluxus.com/" />
        <link rel="alternate" hrefLang="ar" href="https://www.orluxus.com/" />
        <link rel="alternate" hrefLang="x-default" href="https://www.orluxus.com/" />
        <link rel="alternate" type="application/rss+xml" href="https://www.orluxus.com/rss.xml" title="ORLUXUS RSS Feed" />
        <link rel="manifest" href="/manifest.json" />
        <meta name="theme-color" content="#d97706" />
        <link rel="shortcut icon" href="/favicon.ico?v=3" />
        <link rel="icon" type="image/png" sizes="192x192" href="/favicon-192x192.png?v=3" />
        <link rel="icon" type="image/png" sizes="48x48" href="/favicon-48x48.png?v=3" />
        <link rel="icon" type="image/png" sizes="32x32" href="/favicon-32x32.png?v=3" />
        <link rel="icon" type="image/png" sizes="16x16" href="/favicon-16x16.png" />
        <link rel="apple-touch-icon" sizes="180x180" href="/apple-touch-icon.png" />
        <meta name="apple-mobile-web-app-capable" content="yes" />
        <meta name="apple-mobile-web-app-status-bar-style" content="black-translucent" />
        <meta name="apple-mobile-web-app-title" content="ORLUXUS" />
        <meta name="mobile-web-app-capable" content="yes" />
        <script
          nonce={nonce}
          dangerouslySetInnerHTML={{
            __html: `window.__deferredPwaPrompt=null;window.addEventListener('beforeinstallprompt',function(e){e.preventDefault();window.__deferredPwaPrompt=e;});`
          }}
        />
        <script
          nonce={nonce}
          type="application/ld+json"
          dangerouslySetInnerHTML={{
            __html: JSON.stringify({
              "@context": "https://schema.org",
              "@type": "TravelAgency",
              "name": "ORLUXUS",
              "url": "https://www.orluxus.com",
              "logo": "https://www.orluxus.com/logo_gold_icon.png",
              "image": "https://www.orluxus.com/logo_gold_icon.png",
              "description": locale === 'ar' 
                ? "أورلوكسوس - اكتشف الرحلات البحرية الفاخرة والسفاري الصحراوية وجولات مصر الاستثنائية بروح عائلية."
                : "ORLUXUS - Discover premium marine trips, desert safaris, and unforgettable Egypt tours with a family-first experience.",
              "telephone": "+201038820019",
              "email": "info@orluxus.com",
              "address": {
                "@type": "PostalAddress",
                "streetAddress": "3rd Floor, Building 11, Behind Beitak, Taqseem Tareeq El Nasr St - 111",
                "addressLocality": "Hurghada",
                "addressRegion": "Red Sea",
                "addressCountry": "EG"
              },
              "taxID": "781-373-557",
              "sameAs": [
                "https://facebook.com/orluxus",
                "https://www.tiktok.com/@orluxus",
                "https://www.instagram.com/orluxus"
              ]
            })
          }}
        />
      </head>
      <body suppressHydrationWarning>
        <GlobalBackground />
        <LanguageProvider initialLocale={initialLocale}>
          <CurrencyProvider initialCurrency={await getServerCurrency()}>
            <SkipToContent />
            <SplashScreen />
            <LocaleProvider />
            <ServiceWorkerRegistrar />
            <ErrorBoundary>
              <DataUnavailableNotice />
              {children}
            </ErrorBoundary>
            <WhatsAppFloatingButton />
            <AiChatWidget enabled={chatEnabled} />
            <InstallAppBanner />
            <ToastProvider />
            <MainFooter />
          </CurrencyProvider>
        </LanguageProvider>
      </body>
    </html>
  );
}

