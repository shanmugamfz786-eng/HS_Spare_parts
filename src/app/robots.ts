import type { MetadataRoute } from "next";

export default function robots(): MetadataRoute.Robots {
  return {
    rules: [
      {
        userAgent: "*",
        allow: "/",
        disallow: [
          "/admin/",
          "/vendor/",
          "/account/",
          "/cart",
          "/checkout",
          "/wishlist",
          "/api/",
          "/forgot-password",
          "/reset-password",
        ],
      },
    ],
    sitemap: "https://www.hsspareparts.in/sitemap.xml",
    host: "https://www.hsspareparts.in",
  };
}
