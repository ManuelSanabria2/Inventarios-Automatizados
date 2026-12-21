"use client";
import { useRouter } from "next/navigation";
import { useEffect } from "react";
export function RefreshSheets({ active }: { active: boolean }) {
  const router = useRouter();
  useEffect(() => {
    if (!active) return;
    const timer = setInterval(() => {
      if (!document.hidden) router.refresh();
    }, 8000);
    return () => clearInterval(timer);
  }, [active, router]);
  return null;
}
