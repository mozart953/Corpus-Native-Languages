"use client";

import { useEffect, useState } from "react";
import { apiAssetUrl, apiFetch } from "./api";

/**
 * Loads the admin-managed brand icon used beside the navbar title.
 *
 * The public endpoint returns null when no icon has been uploaded, so the
 * navbar keeps its NL badge. A failed request is treated the same way; the
 * icon is presentation only and must never block navigation.
 */
export function useBrandIcon() {
  const [url, setUrl] = useState(null);

  useEffect(() => {
    let cancelled = false;

    apiFetch("/site-images/brand-icon")
      .then((response) => {
        if (!cancelled) setUrl(apiAssetUrl(response?.data?.url) ?? null);
      })
      .catch(() => {
        // The NL badge remains the fallback.
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return url;
}
