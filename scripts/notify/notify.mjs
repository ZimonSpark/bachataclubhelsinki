// Sends an ntfy push for every new Bachata Club application in Firestore,
// then marks it with `notifiedAt` so it's never sent twice.
// Runs on GitHub Actions (see .github/workflows/notify.yml).
import { initializeApp, cert } from "firebase-admin/app";
import { getFirestore, FieldValue } from "firebase-admin/firestore";

const { FIREBASE_SERVICE_ACCOUNT, NTFY_TOPIC, NTFY_TOPIC_BFH, TEST_PUSH } = process.env;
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

async function push({ title, message, tags, collection, topic = NTFY_TOPIC, click = adminLink(collection) }) {
  const res = await fetch("https://ntfy.sh/", {
    method: "POST",
    body: JSON.stringify({ topic, title, message, tags, click }),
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
      d.fee ? `Price: ${d.fee} € (VAT incl.) · ${d.pair ? "pair" : "single artist"}` : "",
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

// --- Bachata Factory Helsinki: team members pressing "Send" on team.html -------------------
// Their answers live in teamAbsences/{token}; team.html rewrites that whole document on every
// save, so what was already notified is kept in adminMeta/teamNotify ({ sent: { token: ms } }).
if (NTFY_TOPIC_BFH) {
  const BFH_CALENDAR = "https://bachatafactoryhelsinki.com/calendar.html";
  const bfhPush = (p) => push({ ...p, topic: NTFY_TOPIC_BFH, click: BFH_CALENDAR });

  if (TEST_PUSH === "true") {
    await bfhPush({
      title: "BFH notifications are on",
      message: "This is a test. When a team member sends their calendar answers, it will arrive here.",
    });
    console.log("BFH test push sent.");
  }

  const metaRef = db.doc("adminMeta/teamNotify");
  const meta = await metaRef.get();
  const known = meta.exists ? meta.get("sent") || {} : null; // null = first run
  const snap = await db.collection("teamAbsences").get();
  const sends = snap.docs
    .map((doc) => ({ token: doc.id, s: doc.get("submitted") }))
    .filter(({ s }) => s?.at?.toMillis)
    .map(({ token, s }) => ({ token, s, ms: s.at.toMillis() }))
    .sort((a, b) => a.ms - b.ms);

  const next = { ...(known || {}) };
  if (known === null) {
    // First run: remember what's already there and send one summary instead of a burst.
    sends.forEach(({ token, ms }) => (next[token] = ms));
    await bfhPush({
      title: "BFH team answers",
      message: `${sends.length} team member(s) had already sent their answers before notifications started. From now on each send arrives here.`,
    });
    console.log(`BFH first run: ${sends.length} existing send(s) recorded.`);
  } else {
    let bfhSent = 0;
    for (const { token, s, ms } of sends) {
      if (next[token] && next[token] >= ms) continue;
      const dancer = await db.doc(`dancers/${token}`).get();
      const name = dancer.get("name") || "A team member";
      const absences = Object.entries(s.absences || {}).sort(([a], [b]) => a.localeCompare(b));
      const confirmed = [...(s.confirmed || [])].sort();
      await bfhPush({
        title: `${name} ${next[token] ? "updated" : "sent"} their team answers`,
        message: [
          `Confirmed: ${confirmed.length} Friday${confirmed.length === 1 ? "" : "s"}`,
          absences.length ? "Absent:" : "No absences",
          ...absences.map(([d, why]) => `  ${day(d)} – ${why}`),
        ].join("\n"),
        tags: ["calendar"],
      });
      next[token] = ms;
      bfhSent++;
      await metaRef.set({ sent: next }, { merge: true });
    }
    console.log(`Sent ${bfhSent} BFH notification(s).`);
  }
  if (known === null) await metaRef.set({ sent: next }, { merge: true });
}
