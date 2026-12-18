# MafiaTeam

Mobile-first companion for organizing and narrating in-person Mafia nights.

## License

MafiaTeam is licensed under **[PolyForm Noncommercial 1.0.0](LICENSE)** ([SPDX](https://spdx.org/licenses/PolyForm-Noncommercial-1.0.0.html)).

You may run, study, and adapt it for a personal or club Mafia night. Keep the license and the `Required Notice` with any copy.

You may **not** sell it, publish it on an app store or marketplace, or otherwise use it commercially without a separate license. To request one, [open an issue](https://github.com/hadimc/MafiaTeam/issues).

## Run

```bash
npm install
cp prisma/club.local.example.json prisma/club.local.json
npx prisma migrate dev
npx prisma db seed
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

Demo seed login: username `host`, password `ChangeMe123`. The example roster is fictional. Put your own group in `prisma/club.local.json` — that file is gitignored and must not be committed. Seed creates Group **مافیا بازان قهار** (`promafiaplayers`).

Do not commit `.env`, `.env.local`, or SQLite databases either.

## iOS simulator

The iOS app loads the Next server. Start the site first:

```bash
npm run dev
```

In another terminal, with the iPhone 17 simulator booted:

```bash
cd mobile
npm run ios
```

`CAP_SERVER_URL` is baked in at sync time. Omit it to point the app at `https://mafia.app.codaze.com`. Set `CAP_SERVER_URL=http://localhost:3000` when the simulator should use the local server.

## Multi-Group (گروه)

Accounts can sign up at `/signup` (Turnstile captcha in production). After email verification, create a Group at `/groups/new`. Group admins invite members by email (same invite UX as before). Users with multiple Groups switch via the Group dropdown; a single Group is selected automatically. Platform super-admins (`SUPER_ADMIN_USERNAME` / `isSuperAdmin`) can list Groups at `/platform`.

Fly deploy stays one app + SQLite volume; set `TURNSTILE_*`, SMTP, and `APP_URL` as secrets.

## Seed and invites

`npx prisma db seed` loads members from `prisma/club.local.json` into Group مافیا بازان قهار. As Group admin, open `/admin/users` to invite people, disable accounts, or send a password-reset link. With SMTP configured, that button emails the user; a copyable link is still shown as backup. Placeholder `@mafiateam.local` addresses are not emailed.

Sample event: `/events/friday-mafia-aug-21`.

As narrator, open the event, finalize the scenario, then **Deal roles**. Players get a full-screen facedown card (hold to peek). The narrator board is `/games/:id/narrator`.

## Contributing

Read [CONTRIBUTING.md](CONTRIBUTING.md). Direct pushes are for **invited collaborators** only. Everyone else should fork and open a pull request from that fork.
