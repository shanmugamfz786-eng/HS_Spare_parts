import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import { unstable_cache } from "next/cache";
import "@/styles/globals.css";
import { StorefrontChrome } from "@/components/layout/storefront-chrome";
import { RouteProgressBar } from "@/components/layout/route-progress-bar";
import { getFooterBusinessInfo } from "@/features/admin/service";

export const metadata: Metadata = {
  metadataBase: new URL("https://www.hsspareparts.in"),
  title: {
    template: "%s | HS Spare Parts Coimbatore",
    default: "HS Spare Parts Coimbatore — Used & New Car Spare Parts",
  },
  description:
    "Buy quality used and new car spare parts in Coimbatore, Tamil Nadu from HS Spare Parts (SIDCO, Sundarapuram). Browse engine, brake, suspension, electrical & body parts.",
  keywords: [
    "coimbatore spare parts",
    "used car spare parts coimbatore",
    "car spare parts coimbatore",
    "second hand car parts coimbatore",
    "HS Spare Parts",
    "automotive spare parts India",
    "genuine auto spares India",
    "suspension and steering",
    "engine parts",
    "brake pads",
  ],
  authors: [{ name: "HS Spare Parts" }],
  alternates: {
    canonical: "./",
  },
  openGraph: {
    type: "website",
    locale: "en_IN",
    url: "https://www.hsspareparts.in",
    siteName: "HS Spare Parts",
    title: "HS Spare Parts Coimbatore — Used & New Car Spare Parts",
    description:
      "Buy quality used and new car spare parts in Coimbatore, Tamil Nadu from HS Spare Parts (SIDCO, Sundarapuram).",
    images: [
      {
        url: "/images/hs-logo.png",
        alt: "HS Spare Parts Coimbatore Logo",
      },
    ],
  },
  twitter: {
    card: "summary_large_image",
    title: "HS Spare Parts Coimbatore — Used & New Car Spare Parts",
    description:
      "Buy quality used and new car spare parts in Coimbatore, Tamil Nadu from HS Spare Parts.",
    images: ["/images/hs-logo.png"],
  },
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#090D18",
  width: "device-width",
  initialScale: 1,
  maximumScale: 1,
  userScalable: false,
};

const getCachedFooterBusinessInfo = unstable_cache(
  async () => getFooterBusinessInfo().catch(() => undefined),
  ["footer-business-info"],
  { revalidate: 300, tags: ["footer-business-info"] }
);

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const contactInfo = await getCachedFooterBusinessInfo();

  const organizationJsonLd = {
    "@context": "https://schema.org",
    "@type": "AutoPartsStore",
    name: "HS SPARE PARTS",
    url: "https://www.hsspareparts.in",
    logo: "https://www.hsspareparts.in/images/hs-logo.png",
    email: contactInfo?.supportEmail || "hsspareparts01@gmail.com",
    telephone: contactInfo?.phoneDisplay || "9384333596",
    address: {
      "@type": "PostalAddress",
      streetAddress: "18/34E, N.No: 122, MGR Nagar, SIDCO (A), Sundarapuram",
      addressLocality: "Coimbatore",
      addressRegion: "Tamil Nadu",
      postalCode: "641021",
      addressCountry: "IN",
    },
  };

  return (
    <html lang="en" className="scroll-smooth overflow-x-hidden">
      <body className="min-h-screen bg-[#F8F9FA] text-charcoal antialiased flex flex-col selection:bg-ember selection:text-paper overflow-x-hidden max-w-full">
        <script
          type="application/ld+json"
          dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
        />
        <Suspense fallback={null}>
          <RouteProgressBar />
        </Suspense>
        <StorefrontChrome contactInfo={contactInfo}>{children}</StorefrontChrome>
      </body>
    </html>
  );
}
