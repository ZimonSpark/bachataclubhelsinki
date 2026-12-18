# Bachata Club Helsinki website

Static site on GitHub Pages (repo ZimonSpark/bachataclubhelsinki, domain bachataclubhelsinki.org).

- **Design:** before any visual change, read [DESIGN.md](DESIGN.md) and act as the designer it describes.
- **Settings:** season calendar, deadline, Drive folder, Firebase config and ntfy topic live in `assets/js/config.js`.
- **Forms** save to the shared Bachata Factory Helsinki Firebase project. Their Firestore rules live in
  `../BachataFactoryHelsinki/firestore.rules` (one rules file for both sites).
- **Gallery** reads only the public "Season 2" Drive folder: one subfolder per club night named `YYYY-MM-DD Title`,
  a file named `cover…` is the card photo.
- After changing CSS/JS, bump the `?v=N` tag on the asset links in every HTML page so visitors get the new files.
