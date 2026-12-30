// =====================================================================
//  Bachata Club Helsinki – site settings
//  Edit this file to change the season calendar or the deadline.
// =====================================================================
window.BCH = {
  // Set to true to show a "dates are placeholders" notice on the forms.
  sampleDates: false,

  // Season 2 club nights (all Fridays, YYYY-MM-DD).
  // "n" = club night number, optional "note" shows under the date.
  clubNights: [
    { date: "2027-02-19", n: 1, note: "Opening party" },
    { date: "2027-03-05", n: 2 },
    { date: "2027-03-12", n: 3 },
    { date: "2027-03-19", n: 4 },
    { date: "2027-04-09", n: 5 },
    { date: "2027-04-16", n: 6 },
    { date: "2027-04-23", n: 7 },
    { date: "2027-05-14", n: 8 },
    { date: "2027-05-21", n: 9 },
    { date: "2027-05-28", n: 10, note: "Closing party" },
  ],
  // Nights dropped from the calendar after volunteers could book them. Shifts still
  // stored for these dates don't count as booked or volunteered hours.
  cancelledNights: ["2027-01-15", "2027-01-22", "2027-01-29"],

  // Artist workshop applications close at midnight Helsinki time
  // at the end of 14 Jan 2027 (= 15 Jan 2027 00:00, UTC+2).
  artistDeadline: "2027-01-15T00:00:00+02:00",

  // Gallery: reads ONLY these Google Drive folders, newest season first. Each
  // must be shared as "Anyone with the link". One subfolder per club night, named
  // "YYYY-MM-DD Title" or "YYYY.MM.DD" (the title is optional). A file whose name
  // starts with "cover" is the card photo.
  gallerySeasons: [
    { name: "Season 2", folderId: "1WtIHuNtFRud5p9NlaELxpMIU59cGUgPM" },
    { name: "Season 1", folderId: "1ruWvaVJpIs5u2XE-_qrvavlAv-Ez7ywx" },
  ],
  // Google API key restricted to bachataclubhelsinki.org + the Drive API.
  driveApiKey: "AIzaSyD9sOkI2mmaV1pq0I-rnu8qyz14KFgtR3Q",

  // Applications are stored in the shared Bachata Factory Helsinki Firebase
  // project (this config is public by design; security lives in the
  // Firestore rules). Set to null for preview mode (nothing is sent).
  firebase: {
    apiKey: "AIzaSyAzPoIMukNNswoUHL_gAtpaXXdSAaGS7yw",
    authDomain: "bachata-factory-helsinki.firebaseapp.com",
    projectId: "bachata-factory-helsinki",
    storageBucket: "bachata-factory-helsinki.firebasestorage.app",
    messagingSenderId: "34439146513",
    appId: "1:34439146513:web:7d892160b957b96c4995b0",
  },

};

// ---------- shared helpers ----------
// Volunteer shifts: the same 1-hour shifts every club night, one volunteer each.
// To change them, edit this list AND the matching shiftTemplate() in the
// Firestore rules (../BachataFactoryHelsinki/firestore.rules).
BCH.shiftRoles = [
  { id: "setup", label: "Setup", starts: ["17:00", "18:00"] },
  { id: "door", label: "Door", starts: ["19:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00"] },
  { id: "admin", label: "Admin", starts: ["20:00", "21:00", "22:00", "23:00"] },
  { id: "cleanup", label: "Cleanup", starts: ["01:00", "02:00"] },
];
// A volunteer can cancel their own shift until this many hours before 17:00 on the night.
BCH.shiftCancelHours = 48;
// Volunteer perks, unlocked by hours volunteered (each past shift = 1 hour).
BCH.perks = [
  { hours: 2, label: "Patch" },
  { hours: 5, label: "Branded water bottle" },
  { hours: 10, label: "Branded hoodie" },
];
// Name shown to the rest of the team: first name + last initial ("Anna V.").
BCH.teamName = (full) => {
  const p = String(full).trim().split(/\s+/);
  return (p.length > 1 ? `${p[0]} ${p[p.length - 1][0].toUpperCase()}.` : p[0]).slice(0, 60);
};
// Perk chart (volunteer area Perks tab and admin Perks tab). `team` maps uid -> name;
// only those people are listed. Each past shift = 1 hour done, later ones = booked.
BCH.perkPeople = (team, shifts, now = Date.now()) => {
  const people = {};
  for (const [uid, name] of Object.entries(team)) people[uid] = { uid, name, done: 0, booked: 0 };
  for (const s of shifts) {
    const p = people[s.uid];
    if (!p || BCH.cancelledNights.includes(s.date)) continue;
    if (BCH.shiftEnd(s.date, s.start) <= now) p.done++; else p.booked++;
  }
  return Object.values(people).sort((a, b) => b.done - a.done || b.booked - a.booked || a.name.localeCompare(b.name));
};
BCH.renderPerks = (box, list, meUid) => {
  const esc = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
  const top = BCH.perks[BCH.perks.length - 1].hours;
  const scale = Math.max(top + 2, ...list.map((p) => p.done + p.booked));
  const pct = (h) => `${(Math.min(h, scale) / scale) * 100}%`;
  box.replaceChildren();
  const head = document.createElement("div");
  head.className = "perk-row perk-head";
  head.innerHTML = `<span class="perk-name"></span><div class="perk-track">${BCH.perks
    .map((k) => `<span class="perk-mark" style="left:${pct(k.hours)}"><b>${k.hours} h</b>${esc(k.label)}</span>`)
    .join("")}</div>`;
  box.append(head);
  if (!list.length) {
    const p = document.createElement("p");
    p.className = "hint";
    p.textContent = "No volunteers on the team yet.";
    box.append(p);
  }
  list.forEach((p) => {
    const row = document.createElement("div");
    row.className = "perk-row" + (p.uid === meUid ? " me" : "");
    const got = BCH.perks.filter((k) => p.done >= k.hours);
    row.title = `${p.name}: ${p.done} h done` + (p.booked ? `, ${p.booked} h booked` : "") +
      (got.length ? ` · earned: ${got.map((k) => k.label).join(", ")}` : "");
    row.dataset.perks = got.length;
    row.innerHTML =
      `<span class="perk-name">${esc(p.name)}${p.uid === meUid ? " <small>(you)</small>" : ""}</span>` +
      `<div class="perk-track">` +
      BCH.perks.map((k) => `<span class="perk-line${p.done >= k.hours ? " reached" : ""}" style="left:${pct(k.hours)}"></span>`).join("") +
      `<span class="perk-bar planned" style="width:${pct(p.done + p.booked)}"></span>` +
      `<span class="perk-bar done" style="width:${pct(p.done)}"></span>` +
      `<span class="perk-hours">${p.done} h</span>` +
      `</div>`;
    box.append(row);
  });
};

// When a shift is over (Helsinki time; hours after midnight belong to the next day).
BCH.shiftEnd = (date, start) => {
  const h = +start.slice(0, 2);
  const t = new Date(`${date}T${start}:00+02:00`).getTime();
  return t + (h < 12 ? 24 : 0) * 3600e3 + 3600e3;
};
// Shifts the admin has opened on a night (clubShiftConfig/{date}.open, keys "role_HH").
// Until the admin changes a night, only the Door shifts are open.
BCH.shiftKey = (role, start) => `${role}_${start.slice(0, 2)}`;
BCH.shiftOpen = (config, date, role, start) =>
  config && config[date] ? config[date].includes(BCH.shiftKey(role, start)) : role === "door";
BCH.shiftId = (date, role, start) => `${date}_${role}_${start.slice(0, 2)}`;
// Last moment a volunteer may cancel: 48 h before 17:00 Helsinki time on the night.
BCH.shiftCancelDeadline = (date) => new Date(`${date}T17:00:00+02:00`).getTime() - BCH.shiftCancelHours * 3600e3;

// Volunteer hourly slots, 17:00–02:00 (stored as the slot's start time).
BCH.hourSlots = ["17:00", "18:00", "19:00", "20:00", "21:00", "22:00", "23:00", "00:00", "01:00"];
BCH.slotEnd = (start) => `${String((parseInt(start, 10) + 1) % 24).padStart(2, "0")}:00`;
// ["17:00","18:00","22:00"] -> "17:00–19:00, 22:00–23:00"; all slots -> "17:00–02:00"
BCH.formatHours = (slots) => {
  const idx = BCH.hourSlots.map((s) => slots.includes(s));
  const ranges = [];
  idx.forEach((on, i) => {
    if (!on) return;
    if (i && idx[i - 1]) ranges[ranges.length - 1][1] = i;
    else ranges.push([i, i]);
  });
  return ranges.map(([a, b]) => `${BCH.hourSlots[a]}–${BCH.slotEnd(BCH.hourSlots[b])}`).join(", ");
};

BCH.parseDate = (iso) => {
  const [y, m, d] = iso.split("-").map(Number);
  return new Date(y, m - 1, d);
};

BCH.formatDate = (iso, opts = { weekday: "short", day: "numeric", month: "short" }) =>
  BCH.parseDate(iso).toLocaleDateString("en-GB", opts);

BCH.isPast = (iso) => {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return BCH.parseDate(iso) < today;
};

// Accepts "+358 40 123 4567", "040-1234567" etc. Needs 7–15 digits.
BCH.validPhone = (v) => {
  const digits = v.replace(/\D/g, "");
  return /^[+\d][\d\s\-()]*$/.test(v.trim()) && digits.length >= 7 && digits.length <= 15;
};

// Phone number -> digits in international form (Finnish 040… -> 35840…),
// so the same person is recognised however they typed their number.
BCH.phoneDigits = (v) => {
  let d = v.replace(/\D/g, "");
  if (v.trim().startsWith("00")) d = d.slice(2);
  else if (!v.trim().startsWith("+") && d.startsWith("0")) d = "358" + d.slice(1);
  return d;
};

const FIREBASE_SDK = "https://www.gstatic.com/firebasejs/10.13.2/";
let dbPromise;
function getDb() {
  dbPromise ??= (async () => {
    const { initializeApp } = await import(FIREBASE_SDK + "firebase-app.js");
    const fs = await import(FIREBASE_SDK + "firebase-firestore.js");
    return { fs, db: fs.getFirestore(initializeApp(BCH.firebase, "bachata-club")) };
  })();
  return dbPromise;
}

// Dates whose workshop already has an artist (dates only, no names). Written by the admin
// page whenever it loads or a workshop is scheduled; read by the artist form.
BCH.takenWorkshops = async () => {
  if (!BCH.firebase) return [];
  const { fs, db } = await getDb();
  const snap = await fs.getDoc(fs.doc(db, "clubPublic", "workshops"));
  return snap.exists() ? snap.data().taken || [] : [];
};

// Sends an application. type: "birthday" | "artist".
BCH.submit = async (type, data) => {
  if (!BCH.firebase) {
    console.info("[preview] would send:", type, data);
    await new Promise((r) => setTimeout(r, 500));
    return { preview: true };
  }
  const { fs, db } = await getDb();
  const doc = { ...data, createdAt: fs.serverTimestamp() };
  try {
    if (type === "birthday") {
      // One birthday dance per person: the document ID is their number.
      // Creating it again is refused by the database rules.
      await fs.setDoc(fs.doc(db, "clubBirthdayDances", data.birthdayWhatsappDigits), doc);
    } else {
      await fs.addDoc(fs.collection(db, "clubArtistApplications"), doc);
    }
    return {};
  } catch (err) {
    console.error(err);
    if (err.code === "permission-denied") {
      throw new Error(type === "birthday"
        ? "A birthday dance has already been requested for this WhatsApp number. Each person can have one per season. Questions? Message us on WhatsApp."
        : "Your application couldn't be accepted. Applications may be closed, or something in the form is off.");
    }
    throw new Error("Couldn't send right now. Check your connection and try again.");
  }
};

// Mark a field wrapper invalid/valid.
BCH.setInvalid = (el, bad) => {
  el.classList.toggle("invalid", bad);
  return !bad;
};

document.addEventListener("DOMContentLoaded", () => {
  const banner = document.getElementById("preview-banner");
  if (banner && (BCH.sampleDates || !BCH.firebase)) {
    const bits = [];
    if (BCH.sampleDates) bits.push("the dates shown are placeholders");
    if (!BCH.firebase) bits.push("applications are not sent anywhere yet");
    banner.textContent = "Preview: " + bits.join(" and ") + ".";
    banner.hidden = false;
  }
});
