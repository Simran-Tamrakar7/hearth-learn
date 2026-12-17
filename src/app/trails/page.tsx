"use client";

/* PAGE: /trails  — redirect to /manuals. Map: ./page_details-code_routes.md */

import { useEffect } from "react";
import { useRouter } from "next/navigation";

export default function RedirectTrailsToManuals() {
  const router = useRouter();

  useEffect(() => {
    router.replace("/manuals");
  }, [router]);

  return null;
}
