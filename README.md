# FinLis — an educational investing simulator

[Русская версия](README.ru.md) · **Version 0.7.0 (beta)** · Licence: all rights reserved ([LICENSE](LICENSE))

**FinLis** (a.k.a. *Oversize*) is a free game that teaches the basics of investing with **virtual money only**.
You build portfolios from Russian stocks, bonds and funds, watch real delayed Moscow Exchange (MOEX) quotes, read
company reports, learn from 52 short lessons, earn achievements and compete with friends and clubs.
Nothing in FinLis is investment advice, and no real money is ever involved.

- Web: <https://ktotolis.github.io/FinLis/>
- Try without an account: <https://ktotolis.github.io/FinLis/school.html?guest=1> (demo mode, nothing leaves your device except quote requests)
- Android: APK in the [Releases](../../releases/tag/apk-latest) (built by GitHub Actions)
- Windows: installer / portable build in the [Releases](../../releases/tag/windows-latest)
- Telegram: [@FinLis_Finis_bot](https://t.me/FinLis_Finis_bot)

## Features

- Virtual portfolios, orders, taxes, fees, dividends and coupons; hard mode; an offshore account and a bank/PDS calculator
- Real MOEX quotes (with a fallback proxy for devices that do not trust the Russian root CA) plus educational bonds and a money-market fund
- 48 interactive lessons, quizzes, a glossary and a scam-awareness section
- Levels, achievements, F-coins, a 3D city (Three.js) with buildings that unlock as you progress
- Optional cloud features: accounts, cross-device saves, chat, friends, clubs, a feed, profile privacy, 2FA, notifications
- Interface in Russian, English and Chinese
- Works as a website, an installable PWA, an Android app (Capacitor) and a Windows app (Electron)

## Repository layout

| Path | What it is |
|---|---|
| `index.html` | Landing page |
| `oversize.html`, `school.html` | The game (single self-contained HTML files; `school.html` is the edition used for the demo and for schools) |
| `sw.js`, `manifest.webmanifest` | PWA service worker and manifest |
| `supabase_setup.sql`, `supabase_patch*.sql` | Database schema and migrations (run them in order in the Supabase SQL editor) |
| `supabase/functions/{moex,register,recover,tgbot}` | Supabase Edge Functions: MOEX quote proxy, registration with captcha, password recovery, Telegram bot |
| `capacitor.config.json`, `package.json`, `.github/workflows/build-apk.yml` | Android build |
| `windows/`, `.github/workflows/build-windows.yml` | Windows build |
| `russian_root_ca.crt` | Public Russian Trusted Root CA certificate (needed to reach MOEX from the Android app) |

## Running it

The game is static: open `oversize.html` in a browser, or serve the folder with any web server.
Without a backend, accounts are local to the device and the cloud features are simply hidden.

**Cloud features (optional).** Create a Supabase project, run `supabase_setup.sql` and then every `supabase_patch*.sql`
in numeric order, deploy the four Edge Functions (`moex`, `register`, `recover`, `tgbot` — all but `moex` with `--no-verify-jwt`),
and put your project URL and *publishable* (anon) key into the cloud configuration at the top of the game's cloud script.
**Never put a `service_role` key or a Telegram bot token in the repository** — Edge Functions read them from
Supabase secrets (`TG_BOT_TOKEN`, `TG_WEBHOOK_SECRET`, `CAPTCHA_SECRET`).
After the secrets are set (or changed), open `https://<project>.supabase.co/functions/v1/tgbot?setup=<TG_WEBHOOK_SECRET>` once:
the function sets the webhook, commands, the “Play” menu button and the bot description.

**Password recovery.** Players create 8 one-time backup codes in the game settings; the `recover` function checks them on the “Forgot password?” screen
(plus the authenticator code when server-side 2FA is on). It needs no extra secrets (Supabase injects `SUPABASE_SERVICE_ROLE_KEY` into the function itself).

**Bot commands.** `/price`, `/catalog` (popular tickers), `/find <name>` (search MOEX by name or ticker), `/index`, `/usd`, `/game`.
Statistics: the bot stores only chat ids and command counters (never message texts). Add your Telegram ID (the `/id` command shows it) to the optional secret `TG_ADMIN_IDS`, and `/stats` will show users today / 7 / 30 days;
the same numbers are available in the SQL Editor: `select * from public.bot_stats();`.

> ⚠️ **Beta.** The servers may be moved to Russia, and it is not yet certain that all player progress will be kept.
> If MOEX shows OFFLINE, a VPN may be the cause: turn it off and reload.

**Android.** Run the *Build APK* workflow (it also runs on every push to `main`). The workflow produces `FinLis.apk`
and publishes it under the `apk-latest` release; installed apps check that release and offer an update.

**Windows.** Run the *Build Windows* workflow. Signing is optional (repository secrets `WIN_CSC_LINK`, `WIN_CSC_KEY_PASSWORD`).

## Roadmap

| Version | Goal | Status |
|---|---|---|
| 0.7 (beta, now) | Playable game, MOEX quotes, lessons, clubs and chat, RU/EN/ZH, Android and Windows builds | done / in test |
| 0.8 | Server-authoritative economy (balances and trades checked on the server) | planned |
| 0.9 | Security review, privacy/legal review (including personal-data rules), release candidate | planned |
| 1.0 | Public release, stores, signed builds | planned |

## Privacy

- **Guest mode** stores everything in your browser. The only network traffic is requests for public quotes (MOEX or our quote proxy).
- **Accounts** (optional) store on a Supabase server: nickname, password hash, your save file (including the date of birth you entered, which is
  used only to apply age-based limits and is not shown to other players), chat messages, friends/club data and profile settings.
- Telegram sign-in sends only the data Telegram provides to bots/mini-apps for that purpose.
- We do not sell data and do not use advertising trackers.
- The authors are not lawyers; if you operate your own deployment, check the personal-data rules that apply to you.

## Security

Please report vulnerabilities privately (GitHub → *Security* → *Report a vulnerability*) instead of opening a public issue.

## Code signing policy

Windows builds are currently **not code-signed**, so Windows SmartScreen may show a warning on first launch ("More info" → "Run anyway"). A paid signing certificate may be added later; until then verify downloads against the Releases page of this repository only.

## Feedback

Questions, bug reports and ideas: use the feedback form: [English](https://forms.yandex.ru/u/6b2b1bd41f1eb5f2fd278878), [中文](https://forms.yandex.ru/u/6b2b1c9d6f1ca406b5277a22), [Русский](https://forms.yandex.ru/u/6b298af46f1ca4d0aa277c2a) (the “Ask a question” button is also in the game, the site and the bot) or Issues.
Legal: [User Agreement](https://ktotolis.github.io/FinLis/terms.html) · [Privacy Policy](https://ktotolis.github.io/FinLis/privacy.html) (sources: `terms.html`, `privacy.html`). The code is not open for reuse (see below), so pull requests are accepted only
after agreement with the author; by sending one you allow the author to use it in the project.

## Licence

Copyright © 2026 Timofey Varapaykin. **All rights reserved.** The source code, texts and original artwork (fox mascot "Finis", banners)
are published for viewing. Copying, modifying, redistributing or using them in another product or service
requires the author's written permission, except what the GitHub Terms of Service allow (viewing and forking inside GitHub).
The logo and app icons are based on the fox from [Fluent Emoji](https://github.com/microsoft/fluentui-emoji) by Microsoft, MIT License.
Third-party components, artwork and 3D models keep their own licences and are listed with their authors in [NOTICE](NOTICE).

*Disclaimer: FinLis is an educational game. Prices are delayed public data. Past results of the simulation do not predict real markets. FinLis is not affiliated with the Moscow Exchange or with any company shown in the game.*
