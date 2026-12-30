# Bachata Club Helsinki website

Static site on GitHub Pages (repo ZimonSpark/bachataclubhelsinki, domain bachataclubhelsinki.org).

- **Design:** before any visual change, read [DESIGN.md](DESIGN.md) and act as the designer it describes.
- **Settings:** season calendar, deadline, Drive folders and Firebase config live in `assets/js/config.js`.
- **Forms** save to the shared Bachata Factory Helsinki Firebase project. Their Firestore rules live in
  `../BachataFactoryHelsinki/firestore.rules` (one rules file for both sites).
- **Gallery** reads only the public season folders in `BCH.gallerySeasons` (config.js): one subfolder per club night named
  `YYYY-MM-DD Title` or `YYYY.MM.DD` (title optional),
  a file named `cover…` is the card photo.
- After changing CSS/JS, bump the `?v=N` tag on the asset links in every HTML page so visitors get the new files.
- **Volunteers:** apply/log in with Google; `clubVolunteers/{uid}` (status pending → approved by admin). Approved volunteers book 1-hour shifts
  (`BCH.shiftRoles` in config.js, mirrored by `shiftTemplate()` in the rules): `clubShifts/{date_role_HH}` + `clubShiftLocks/{date_uid}`
  written in one batch = one volunteer per shift, one shift per volunteer per night; self-cancel until 48 h before. Admin opens/closes shifts, assigns and removes volunteers per night in admin-shifts.html (lock docs are never updated, so assigning also respects one-per-night) (`clubShiftConfig/{date}.open`; default: only Door open).
- **Workshop assigned:** scheduling an artist in admin-calendar.html (`scheduledDate`) also writes the dates, no names, to the public doc
  `clubPublic/workshops.taken` (synced on every admin load); artists.html shows those nights as "Workshop assigned" and leaves them out of the application.
- **Perks tab** (volunteer area): bars of hours volunteered (past shifts = 1 h each, booked = faint) crossing `BCH.perks` lines (shared chart: `BCH.perkPeople` / `BCH.renderPerks` in config.js; admin version with full names in admin-perks.html).
  Names come from `clubTeam/{uid}` = { name: "Anna V." }, which the admin page syncs with approved volunteers on every load.
- **Notifications:** `.github/workflows/notify.yml` runs every ~10 min, reads new applications with the `bch-notifier`
  service account (secret `FIREBASE_SERVICE_ACCOUNT`, Firestore-only role) and pushes them to ntfy (secret `NTFY_TOPIC`).
  Each sent application gets a `notifiedAt` field. It also pushes Bachata Factory Helsinki team answers (team.html "Send",
  `teamAbsences/{token}.submitted`) to a separate topic (secret `NTFY_TOPIC_BFH`), tracked in `adminMeta/teamNotify`. Run it by hand with "Run workflow" (tick "test" for a test push).
