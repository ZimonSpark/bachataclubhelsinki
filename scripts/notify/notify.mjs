// Sends an ntfy push for every new Bachata Club application in Firestore,
// then marks it with `notifiedAt` so it's never sent twice.
// Runs on GitHub Actions (see .github/workflows/notify.yml).
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const { FIREBASE_SERVICE_ACCOUNT, NTFY_TOPIC, TEST_PUSH } = process.env;
if (!FIREBASE_SERVICE_ACCOUNT || !NTFY_TOPIC) {
  console.error("Missing FIREBASE_SERVICE_ACCOUNT or NTFY_TOPIC secret.");
  process.exit(1);
}

initializeApp({ credential: cert(JSON.parse(FIREBASE_SERVICE_ACCOUNT)) });
const db = getFirestore();

// Tapping a notification opens the club's admin page at the right section.
const adminLink = (collection) =>
  `https://bachataclubhelsinki.org/admin.html#${
    { clubBirthdayDances: "birthdays", clubArtistApplications: "artists", clubVolunteers: "volunteers" }[collection]
  }`;

const day = (iso) =>
  new Date(`${iso}T12:00:00Z`).toLocaleDateString("en-GB", {
    weekday: "short", day: "numeric", month: "short", timeZone: "Europe/Helsinki",
  });

async function push({ title, message, tags, collection }) {
  const res = await fetch("https://ntfy.sh/", {
    method: "POST",
    body: JSON.stringify({ topic: NTFY_TOPIC, title, message, tags, click: adminLink(collection) }),
  });
  if (!res.ok) throw new Error(`ntfy ${res.status}: ${await res.text()}`);
}

// Hourly slots 17:00–02:00, as on the website. ["17:00","18:00"] -> "17:00–19:00"
const SLOTS = ["17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00"];
const end = (s) => `${String((parseInt(s, 10) + 1) % 24).padStart(2, "0")}:00`;
function hours(slots) {
  if (!slots || slots.length === SLOTS.length) return "all night";
  const ranges = [];
  SLOTS.forEach((s, i) => {
    if (!slots.includes(s)) return;
    if (i && slots.includes(SLOTS[i - 1])) ranges[ranges.length - 1][1] = s;
    else ranges.push([s, s]);
  });
  return ranges.map(([a, b]) => `${a}–${end(b)}`).join(", ");
}

const FORMS = {
  clubBirthdayDances: (d) => ({
    title: "New birthday dance request",
    message: [
      `${d.birthdayName}${d.forSomeoneElse ? ` (booked by ${d.applicantName})` : ""}`,
      `Club night: ${day(d.date)}`,
      `Song: ${d.song}`,
      `WhatsApp: ${d.birthdayWhatsapp}${d.forSomeoneElse ? ` · booker ${d.applicantWhatsapp}` : ""}`,
    ].join("\n"),
  }),
  clubArtistApplications: (d) => ({
    title: "New artist workshop application",
    message: [
      `${d.name} · ${d.social}`,
      `Favourite: ${day(d.favourite)}`,
      `Possible: ${d.possible.length ? d.possible.map(day).join(", ") : "none"}`,
      `WhatsApp: ${d.whatsapp}`,
      d.description ? `“${d.description}”` : "",
    ].filter(Boolean).join("\n"),
  }),
  clubVolunteers: (d) => ({
    title: "New volunteer application",
    message: [
      d.name,
      "Could help:",
      ...(d.availability || []).map((x) => `  ${day(x)} ${hours(d.availabilityHours?.[x])}`),
      `WhatsApp: ${d.whatsapp}`,
      d.why ? `“${d.why}”` : "",
      "Approve on the admin page.",
    ].filter(Boolean).join("\n"),
  }),
};

if (TEST_PUSH === "true") {
  await push({
    title: "Bachata Club notifications are on",
    message: "This is a test. New birthday dance requests and artist applications will arrive here.",
    collection: "clubBirthdayDances",
  });
  console.log("Test push sent.");
}

let sent = 0;
for (const [collection, format] of Object.entries(FORMS)) {
  const snap = await db.collection(collection).get();
  const fresh = snap.docs
    .filter((doc) => !doc.get("notifiedAt"))
    .sort((a, b) => (a.get("createdAt")?.toMillis() ?? 0) - (b.get("createdAt")?.toMillis() ?? 0));
  for (const doc of fresh) {
    await push({ ...format(doc.data()), collection });
    await doc.ref.update({ notifiedAt: FieldValue.serverTimestamp() });
    sent++;
  }
}
console.log(`Sent ${sent} notification(s).`);
