import type { Metadata } from "next";
import Bar from "@/components/Bar";
import Icon from "@/components/Icon";
import Portrait from "@/components/Portrait";
import { LINKS } from "@/lib/site";

export const metadata: Metadata = {
  title: "Contact · James Tran",
  description: "How to reach James Tran (Trần Hải Dương).",
};

// Strip the scheme so a link reads as its address, e.g. github.com/fuisl
const shown = (href: string) => href.replace(/^mailto:/, "").replace(/^https?:\/\/(www\.)?/, "").replace(/\/$/, "");

export default function Contact() {
  const links = LINKS.filter((l) => l.href);
  return (
    <div className="page">
      <Bar />
      <main className="contact">
        <div className="wrap contact-in">
          <div className="contact-name">
            <h1 className="weave">James Tran</h1>
            <p className="contact-sub">Trần Hải Dương. Researcher, teacher and builder.</p>
          </div>
          <div className="contact-pic">
            <Portrait src="/portrait.png" alt="James laughing, glasses on, in a white T-shirt, drawn in dithered blue and orange pixels" />
          </div>
          <div className="contact-text">
            <ul className="contact-links">
              {links.map((l) => (
                <li key={l.label}>
                  <a href={l.href} target={l.href.startsWith("http") ? "_blank" : undefined} rel="noreferrer">
                    <span className="cl-label"><Icon name={l.icon} />{l.label}</span>
                    <span className="cl-addr">{shown(l.href)}</span>
                  </a>
                </li>
              ))}
            </ul>
          </div>
        </div>
      </main>
    </div>
  );
}
