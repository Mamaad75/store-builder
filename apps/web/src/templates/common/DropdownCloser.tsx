"use client";

import { useEffect } from "react";

/** Closes the page's open dropdowns (`<details data-dropdown>`) on a click outside them, on Escape, and when a link inside is chosen. */
export default function DropdownCloser() {
  useEffect(() => {
    const open = () => [...document.querySelectorAll<HTMLDetailsElement>("details[data-dropdown][open]")];
    const onClick = (e: MouseEvent) => {
      const target = e.target as Node;
      for (const d of open()) {
        const inside = d.contains(target);
        if (!inside || (target instanceof Element && target.closest("a"))) d.open = false;
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      for (const d of open()) {
        d.open = false;
        d.querySelector("summary")?.focus();
      }
    };
    document.addEventListener("click", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("click", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, []);
  return null;
}
