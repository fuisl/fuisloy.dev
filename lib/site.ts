// Everything you are likely to edit lives here.

export const WORDS = [
  "Hi, I'm James.",
  "I research.",
  "I teach.",
  "I build.",
  "I take photos.",
  "I love being outside.",
  "Mostly, I make cool stuff.",
];

// Contact links, in order. Leave a link as "" to hide it.
export const LINKS: { label: string; href: string; icon: "github" | "linkedin" | "instagram" | "cv" }[] = [
  { label: "GitHub", href: "https://github.com/fuisl", icon: "github" },
  { label: "LinkedIn", href: "", icon: "linkedin" }, // e.g. "https://www.linkedin.com/in/<you>/"
  { label: "Instagram", href: "", icon: "instagram" }, // e.g. "https://www.instagram.com/<you>/"
  { label: "CV", href: "", icon: "cv" }, // e.g. "/cv.pdf": put the file in /public
];

export const SHOW_NOTES = false;

// The paper/space switch in the header. Hidden until the colouring is settled.
export const SHOW_THEME_TOGGLE = false;
