"use client";

import React from "react";
import { usePathname } from "next/navigation";
import { Header } from "./header";
import { Footer } from "./footer";
import type { FooterBusinessInfoDTO } from "@/features/admin/service";

export function StorefrontChrome({
  children,
  contactInfo,
}: {
  children: React.ReactNode;
  contactInfo?: FooterBusinessInfoDTO;
}) {
  const pathname = usePathname();
  const isPortalRoute = pathname?.startsWith("/admin") || pathname?.startsWith("/vendor");

  if (isPortalRoute) {
    return <div className="min-h-screen flex flex-col flex-1">{children}</div>;
  }

  return (
    <>
      <Header />
      <main className="flex-1 flex flex-col">{children}</main>
      <Footer contactInfo={contactInfo} />
    </>
  );
}
