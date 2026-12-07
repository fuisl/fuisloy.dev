# fuisloy.dev

James Tran's personal site. Next.js (App Router), deployed on Vercel.

- `lib/site.ts`: opening words, contact links, notes and theme-toggle switches
- `lib/hero.ts`: the dithered hero field (precomputed per size, cheap per frame)
- `components/Home.tsx`: scroll-pinned intro and hero canvas
- `components/Bar.tsx`: the header shared by every page
- `app/contact/page.tsx`: the contact page

```bash
npm install
npm run dev
```
