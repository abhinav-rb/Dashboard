import type { MetadataRoute } from "next";

// Private, auth-gated app — tell crawlers not to index anything.
export default function robots(): MetadataRoute.Robots {
  return {
    rules: { userAgent: "*", disallow: "/" },
  };
}
