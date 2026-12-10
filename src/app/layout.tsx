import type { Metadata, Viewport } from "next";
import { Suspense } from "react";
import "@/styles/globals.css";
import { StorefrontChrome } from "@/components/layout/storefront-chrome";
import { RouteProgressBar } from "@/components/layout/route-progress-bar";
import { getFooterBusinessInfo } from "@/features/admin/service";

export const metadata: Metadata = {
  title: {
    template: "%s | HS Spare Parts",
    default: "HS Spare Parts — Right Part. Right Price. Guaranteed Fitment.",
  },
  description:
    "Discover quality automotive spare parts for your car. Browse engine parts, suspension, steering, brakes, and more with vehicle fitment assistance.",
  keywords: [
    "automotive spare parts",
    "car parts online",
    "genuine auto spares India",
    "suspension and steering",
    "engine parts",
    "brake pads",
    "OEM car spares",
  ],
  authors: [{ name: "HS Spare Parts" }],
  robots: {
    index: true,
    follow: true,
  },
};

export const viewport: Viewport = {
  themeColor: "#090D18",
  width: "device-width",
  initialScale: 1,
  maximumScale: 5,
};

export default async function RootLayout({
  children,
}: Readonly<{
  children: React.ReactNode;
}>) {
  const contactInfo = await getFooterBusinessInfo().catch(() => undefined);

  return (
    <html lang="en" className="scroll-smooth">
      <body className="min-h-screen bg-[#F8F9FA] text-charcoal antialiased flex flex-col selection:bg-ember selection:text-paper">
        <Suspense fallback={null}>
          <RouteProgressBar />
        </Suspense>
        <StorefrontChrome contactInfo={contactInfo}>{children}</StorefrontChrome>
      </body>
    </html>
  );
}
