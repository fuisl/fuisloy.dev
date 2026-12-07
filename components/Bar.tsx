"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { SHOW_NOTES, SHOW_THEME_TOGGLE } from "@/lib/site";

export default function Bar() {
  const [night, setNight] = useState(false);
  const [leak, setLeak] = useState(false);

  useEffect(() => {
    if (SHOW_THEME_TOGGLE && localStorage.getItem("night") === "1") setNight(true);
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = night ? "night" : "day";
  }, [night]);

  const toggleNight = () => {
    const next = !night;
    setNight(next);
    try { localStorage.setItem("night", next ? "1" : "0"); } catch {}
    if (!window.matchMedia("(prefers-reduced-motion: reduce)").matches) { setLeak(true); setTimeout(() => setLeak(false), 650); }
  };

  return (
    <>
      {leak && <div className="leak" aria-hidden="true" />}
      <header className="bar">
        <Link href="/">james</Link>
        <nav>
          {SHOW_NOTES && <Link href="/#notes">notes</Link>}
          <Link href="/contact">contact</Link>
          {SHOW_THEME_TOGGLE && (
            <button onClick={toggleNight} aria-pressed={night} aria-label="Switch between paper and space">
              {night ? "☼" : "☾"}
            </button>
          )}
        </nav>
      </header>
    </>
  );
}
