# FinLis — an educational investing simulator

[Русская версия](README.ru.md) · **Version 0.7.0 (beta)** · Licence: [Apache-2.0](LICENSE)

**FinLis** (a.k.a. *Oversize*) is a free, open-source game that teaches the basics of investing with **virtual money only**.
You build portfolios from Russian stocks, bonds and funds, watch real delayed Moscow Exchange (MOEX) quotes, read
company reports, learn from 46 short lessons, earn achievements and compete with friends and clubs.
Nothing in FinLis is investment advice, and no real money is ever involved.

- Web: <https://ktotolis.github.io/FinLis/>
- Try without an account: <https://ktotolis.github.io/FinLis/school.html?guest=1> (demo mode, nothing leaves your device except quote requests)
- Android: APK in the [Releases](../../releases/tag/apk-latest) (built by GitHub Actions)
- Windows: installer / portable build in the [Releases](../../releases/tag/windows-latest)
- Telegram: [@FinLis_Finis_bot](https://t.me/FinLis_Finis_bot)

## Features

- Virtual portfolios, orders, taxes, fees, dividends and coupons; hard mode; an offshore account and a bank/PDS calculator
- Real MOEX quotes (with a fallback proxy for devices that do not trust the Russian root CA) plus educational bonds and a money-market fund
- 46 interactive lessons, quizzes, a glossary and a scam-awareness section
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
| `supabase/functions/{moex,register,tgbot}` | Supabase Edge Functions: MOEX quote proxy, registration with captcha, Telegram bot |
| `capacitor.config.json`, `package.json`, `.github/workflows/build-apk.yml` | Android build |
| `windows/`, `.github/workflows/build-windows.yml` | Windows build |
| `russian_root_ca.crt` | Public Russian Trusted Root CA certificate (needed to reach MOEX from the Android app) |

## Running it

The game is static: open `oversize.html` in a browser, or serve the folder with any web server.
Without a backend, accounts are local to the device and the cloud features are simply hidden.

**Cloud features (optional).** Create a Supabase project, run `supabase_setup.sql` and then every `supabase_patch*.sql`
in numeric order, deploy the three Edge Functions (`moex`, `register`, `tgbot` — the last two with `--no-verify-jwt`),
and put your project URL and *publishable* (anon) key into the cloud configuration at the top of the game's cloud script.
**Never put a `service_role` key or a Telegram bot token in the repository** — Edge Functions read them from
Supabase secrets (`TG_BOT_TOKEN`, `TG_WEBHOOK_SECRET`, `CAPTCHA_SECRET`).
After the secrets are set (or changed), open `https://<project>.supabase.co/functions/v1/tgbot?setup=<TG_WEBHOOK_SECRET>` once:
the function sets the webhook, commands, the “Play” menu button and the bot description.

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

Free code signing for Windows builds is planned through [SignPath.io](https://signpath.io), with a certificate from the
[SignPath Foundation](https://signpath.org). Signed releases will be built only from this repository by the public GitHub Actions
workflow, and only commits to `main` approved by the maintainer will be signed. *(This section applies once the application is approved; until then Windows builds are unsigned.)*

## Contributing

Issues and pull requests are welcome. Keep changes small, test in a browser (desktop and a 360 px wide phone viewport) and
do not add tracking or real-money features.

## Licence

The code is licensed under the **Apache License 2.0** — see [LICENSE](LICENSE) and [NOTICE](NOTICE).
Original artwork (fox mascot, icons) is not covered by the licence unless stated otherwise; third-party components keep their own licences (listed in `NOTICE`).

*Disclaimer: FinLis is an educational game. Prices are delayed public data. Past results of the simulation do not predict real markets. FinLis is not affiliated with the Moscow Exchange or with any company shown in the game.*
