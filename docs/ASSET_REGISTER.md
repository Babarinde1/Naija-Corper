# Naija Corper — Asset Register

All brand, visual, and icon assets used in **Naija Corper** are original project assets. They do **not** use official NYSC logos, coats of arms, or seals.

## Active Application Assets

| Asset File | Purpose / Location | Origin / Tool | Representation Notice | Licence / Usage |
| :--- | :--- | :--- | :--- | :--- |
| `/src/assets/images/naija_corper_logo_1798191914320.jpg` | Primary **Naija Corper** brand logo (nav, footer, privacy header) | Generated via `generate_image` (N + emerald compass chevron + warm gold fletching) | Original independent brand mark — does not depict or imitate NYSC insignia | Project-generated asset; independent project use |
| `/src/assets/images/real_corps_campus_walk_1798191916498.jpg` | Homepage editorial visual & source for social share card | Generated via `generate_image` | Candid documentary-style visual of Nigerian youth service | Project-generated asset; illustrative use only |
| `/src/assets/images/real_corps_team_meeting_1798191916018.jpg` | Community Development Service (CDS) collaboration visual | Generated via `generate_image` | Candid documentary-style visual of a collaborative team meeting | Project-generated asset; illustrative use only |
| `/src/assets/images/real_corps_voice_caller_1798191918720.jpg` | Voice & FAQ section visual | Generated via `generate_image` | Candid documentary-style visual representing mobile voice guidance | Project-generated asset; illustrative use only |
| `/src/assets/images/real_corps_portrait_phone_1798191917921.jpg` | Readiness / stats split portrait visual | Generated via `generate_image` | Candid documentary-style portrait using a smartphone | Project-generated asset; illustrative use only |

## Favicon, PWA & Social Share Assets (`/public/`)

| Asset File | Dimensions / Format | Purpose |
| :--- | :--- | :--- |
| `/public/favicon.svg` | Vector SVG | Crisp scalable browser tab icon matching the Naija Corper logo |
| `/public/favicon.ico` | Multi-size ICO (16/32/48) | Legacy & desktop browser tab favicon |
| `/public/favicon-16x16.png` | 16×16 PNG | Standard small browser tab favicon |
| `/public/favicon-32x32.png` | 32×32 PNG | HiDPI browser tab favicon |
| `/public/apple-touch-icon.png` | 180×180 PNG | iOS home-screen icon |
| `/public/icon-192.png` | 192×192 PNG | Android / PWA install icon |
| `/public/icon-512.png` | 512×512 PNG | High-resolution PWA splash / store icon |
| `/public/og-image.jpg` | 1200×630 JPEG | OpenGraph & Twitter/X link preview card |
| `/public/site.webmanifest` | Web App Manifest | App metadata, theme colors (`#123B32` / `#F7F8F5`), icon entries |
| `/public/robots.txt` | Text | Allows public pages; disallows `/admin` and `/api/` |

## Legacy / Superseded Assets

Earlier pre-rebrand assets (`corpsconnect_emblem_logo_*.jpg`, `nysc_hero_corps_members_*.jpg`, `nysc_orientation_community_*.jpg`, `nysc_voice_assistance_*.jpg`, `nysc_passing_out_parade_*.jpg`) remain in `src/assets/images/` for history only and are **not** referenced by `src/constants/assets.ts` or any active UI component.

> **Governance note:** If replacing illustrative visuals with licensed photography in a future public release, record photographer attribution, model releases where applicable, and verified license terms in this register.
