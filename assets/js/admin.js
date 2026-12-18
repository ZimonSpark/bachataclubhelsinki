(() => {
  const ADMIN_EMAIL = "simon.borali7@gmail.com"; // must match isAdmin() in the Firestore rules
  const SDK = "https://www.gstatic.com/firebasejs/10.13.2/";
  const $ = (id) => document.getElementById(id);
  const status = $("status");

  let fb; // { auth, authMod, db, fs }
  async function firebase() {
    if (fb) return fb;
    const { initializeApp } = await import(SDK + "firebase-app.js");
    const authMod = await import(SDK + "firebase-auth.js");
    const fs = await import(SDK + "firebase-firestore.js");
    const app = initializeApp(BCH.firebase, "bch-admin");
    fb = { auth: authMod.getAuth(app), authMod, db: fs.getFirestore(app), fs };
    return fb;
  }

  // ---------- small helpers ----------
  const el = (tag, cls, text) => {
    const e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  };
  const longDate = (iso) => BCH.formatDate(iso, { weekday: "short", day: "numeric", month: "short", year: "numeric" });
  const stamp = (ts) =>
    ts?.toDate ? ts.toDate().toLocaleString("en-GB", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" }) : "–";

  function link(href, text) {
    const a = el("a", null, text);
    a.href = href;
    a.target = "_blank";
    a.rel = "noopener";
    return a;
  }
  const whatsapp = (num) => link(`https://wa.me/${BCH.phoneDigits(num)}`, num);
  function socialLink(v) {
    const s = v.trim();
    if (/^https?:\/\//i.test(s)) return link(s, s);
    if (/^@?[\w.]{2,30}$/.test(s)) return link(`https://instagram.com/${s.replace(/^@/, "")}`, s);
    return document.createTextNode(s);
  }
  function songValue(v) {
    const m = v.match(/https?:\/\/\S+/);
    return m ? link(m[0], v) : document.createTextNode(v);
  }

  // Builds one collapsible application: summary line + definition list.
  const BIN =
    '<svg viewBox="0 0 24 24" width="17" height="17" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round"><path d="M3 6h18"/><path d="M8 6V4h8v2"/>' +
    '<path d="M19 6l-1 14H6L5 6"/><path d="M10 11v6M14 11v6"/></svg>';

  // Two-press delete: the first press arms the button, the second deletes.
  // It disarms itself after 4 seconds.
  function deleteButton(label, ref) {
    const b = el("button", "bin");
    b.type = "button";
    b.innerHTML = BIN + '<span class="bin-text">Delete?</span>';
    b.title = `Delete ${label}`;
    b.setAttribute("aria-label", `Delete ${label}`);
    let timer;
    b.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      if (!b.classList.contains("armed")) {
        b.classList.add("armed");
        b.setAttribute("aria-label", `Press again to delete ${label}`);
        timer = setTimeout(() => {
          b.classList.remove("armed");
          b.setAttribute("aria-label", `Delete ${label}`);
        }, 4000);
        return;
      }
      clearTimeout(timer);
      b.disabled = true;
      try {
        const { fs } = await firebase();
        await fs.deleteDoc(ref);
        await load();
      } catch (err) {
        b.disabled = false;
        b.classList.remove("armed");
        status.textContent = "Couldn't delete: " + err.message;
      }
    });
    return b;
  }

  function appCard(title, subtitle, when, rows, ref) {
    const d = el("details", "app");
    const s = el("summary");
    const who = el("span", "who-line", title);
    if (subtitle) { who.append(" "); who.append(el("small", null, subtitle)); }
    s.append(who, el("span", "when", when));
    if (ref) s.append(deleteButton(`the application from ${title}`, ref));
    const dl = el("dl", "details");
    rows.forEach(([label, value]) => {
      if (value == null || value === "") return;
      const dd = el("dd");
      dd.append(value instanceof Node ? value : document.createTextNode(String(value)));
      dl.append(el("dt", null, label), dd);
    });
    d.append(s, dl);
    return d;
  }

  // ---------- render ----------
  function renderArtists(docs) {
    const list = $("artist-list");
    list.replaceChildren();
    $("artist-count").textContent = docs.length;
    if (!docs.length) return list.append(el("p", "empty", "No applications yet."));

    docs.forEach((a) => {
      const chips = el("div", "dates");
      BCH.clubNights.forEach((n) => {
        const kind = a.favourite === n.date ? "favourite" : a.possible?.includes(n.date) ? "possible" : "not_possible";
        const label = BCH.formatDate(n.date, { day: "numeric", month: "short" });
        chips.append(el("span", `chip ${kind}`, (kind === "favourite" ? "★ " : "") + label));
      });
      list.append(appCard(a.name, `★ ${BCH.formatDate(a.favourite)}`, `sent ${stamp(a.createdAt)}`, [
        ["Dancers / artists", a.name],
        ["Instagram / social", a.social ? socialLink(a.social) : (a.nickname || "")],
        ["WhatsApp", whatsapp(a.whatsapp)],
        ["Favourite date", longDate(a.favourite)],
        ["Possible", (a.possible || []).map(longDate).join(" · ") || "none"],
        ["Not possible", (a.notPossible || []).map(longDate).join(" · ") || "none"],
        ["All dates", chips],
        ["Description", a.description],
        ["Sent", stamp(a.createdAt)],
      ], a._ref));
    });
  }

  function renderBirthdays(docs) {
    const list = $("birthday-list");
    list.replaceChildren();
    $("birthday-count").textContent = docs.length;
    if (!docs.length) return list.append(el("p", "empty", "No birthday dance requests yet."));

    docs.forEach((b) => {
      list.append(appCard(b.birthdayName, BCH.formatDate(b.date), `sent ${stamp(b.createdAt)}`, [
        ["Birthday person", b.birthdayName],
        ["Their WhatsApp", whatsapp(b.birthdayWhatsapp)],
        ["Club night", longDate(b.date)],
        ["Song", songValue(b.song)],
        ["Booked by", b.forSomeoneElse ? b.applicantName : "themselves"],
        ["Booker's WhatsApp", b.forSomeoneElse ? whatsapp(b.applicantWhatsapp) : ""],
        ["Sent", stamp(b.createdAt)],
      ], b._ref));
    });
  }

  // ---------- calendar (admin-calendar.html) ----------
  // Every Friday of the season grouped by month; each club night lists the artists
  // who picked it as Favourite or Possible, plus birthday dances booked for it.
  function renderCalendar(artists, birthdays) {
    const root = $("calendar");
    root.replaceChildren();
    const pad = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const nights = BCH.clubNights;
    const nightByDate = Object.fromEntries(nights.map((n) => [n.date, n]));
    const who = (list, test) => list.filter(test);

    const first = BCH.parseDate(nights[0].date);
    const last = BCH.parseDate(nights[nights.length - 1].date);
    const start = new Date(first.getFullYear(), first.getMonth(), 1);
    const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
    while (start.getDay() !== 5) start.setDate(start.getDate() + 1);

    function nameRow(label, kind, people, nameOf, detailOf) {
      const row = el("div", `cal-row ${kind}`);
      row.append(el("span", "cal-row-label", label));
      const names = el("div", "names");
      if (!people.length) names.append(el("span", "none", "nobody yet"));
      people.forEach((p) => {
        const chip = el("span", `name ${kind}`, nameOf(p));
        chip.title = detailOf(p);
        names.append(chip);
      });
      row.append(names);
      return row;
    }

    let grid;
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
      if (!grid || d.getDate() <= 7) {
        const month = el("section", "cal-month");
        month.append(el("h2", "cal-title", d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })));
        grid = el("div", "cal-nights");
        month.append(grid);
        root.append(month);
      }
      const date = iso(d);
      const night = nightByDate[date];
      const head = el("div", "night-head");
      const num = el("div", "fri-date");
      num.append(el("span", "dnum", String(d.getDate())), el("span", "dname", "Fri"));
      head.append(num);

      if (!night) {
        const card = el("div", "night no-party");
        head.append(el("div", "night-info", "No club night"));
        card.append(head);
        grid.append(card);
        continue;
      }

      const favs = who(artists, (a) => a.favourite === date);
      const poss = who(artists, (a) => a.possible?.includes(date));
      const bdays = who(birthdays, (b) => b.date === date);
      const card = el("div", "night party" + (favs.length ? " has-fav" : "") + (bdays.length ? " has-bday" : ""));
      const info = el("div", "night-info", `Club night #${night.n}`);
      if (night.note) info.append(el("small", null, night.note));
      head.append(info);
      const tally = el("div", "tally");
      tally.append(
        el("span", "t-fav", `${favs.length} fav`),
        el("span", "t-pos", `${poss.length} possible`),
        el("span", "t-bday", `${bdays.length} birthday${bdays.length === 1 ? "" : "s"}`),
      );
      head.append(tally);
      card.append(
        head,
        nameRow("Favourite", "favourite", favs, (a) => a.name, (a) => `${a.social} · ${a.whatsapp}`),
        nameRow("Possible", "possible", poss, (a) => a.name, (a) => `${a.social} · ${a.whatsapp}`),
      );
      card.append(nameRow("Birthday", "birthday", bdays, (b) => b.birthdayName, (b) => `Song: ${b.song}`));
      grid.append(card);
    }
  }

  async function load() {
    const { db, fs } = await firebase();
    status.textContent = "Loading applications…";
    const newestFirst = (snap) =>
      snap.docs.map((d) => ({ ...d.data(), _ref: d.ref })).sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
    const [artists, birthdays] = await Promise.all([
      fs.getDocs(fs.collection(db, "clubArtistApplications")).then(newestFirst),
      fs.getDocs(fs.collection(db, "clubBirthdayDances")).then(newestFirst),
    ]);
    if ($("artist-list")) {
      renderArtists(artists);
      renderBirthdays(birthdays);
    }
    if ($("calendar")) renderCalendar(artists, birthdays);
    $("updated").textContent = "Updated " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    status.textContent = "";
    $("data-view").hidden = false;
    // Opened from a notification (admin.html#artists / #birthdays): jump to that section.
    const target = location.hash && document.querySelector(location.hash + ".group");
    if (target && !load.scrolled) {
      load.scrolled = true;
      target.open = true;
      target.scrollIntoView({ behavior: "smooth", block: "start" });
    }
  }

  // ---------- calendar switches ----------
  document.querySelectorAll(".cal-switch input").forEach((box) => {
    const key = "bch-cal-" + box.value;
    box.checked = localStorage.getItem(key) !== "off";
    const apply = () => $("calendar").classList.toggle("hide-" + box.value, !box.checked);
    apply();
    box.addEventListener("change", () => {
      localStorage.setItem(key, box.checked ? "on" : "off");
      apply();
    });
  });

  // ---------- auth ----------
  async function start() {
    const { auth, authMod } = await firebase();
    authMod.onAuthStateChanged(auth, async (user) => {
      $("data-view").hidden = true;
      if (!user) {
        status.textContent = "";
        $("who").textContent = "";
        $("signout").hidden = true;
        $("signin-view").hidden = false;
        return;
      }
      $("signin-view").hidden = true;
      $("who").textContent = user.email;
      $("signout").hidden = false;
      if (user.email !== ADMIN_EMAIL) {
        status.textContent = "This account doesn't have admin access. Sign out and use the club's admin account.";
        return;
      }
      load().catch((err) => {
        console.error(err);
        status.textContent = "Couldn't load the applications: " + err.message;
      });
    });

    $("signin").addEventListener("click", async () => {
      $("signin-error").textContent = "";
      try {
        await authMod.signInWithPopup(auth, new authMod.GoogleAuthProvider());
      } catch (err) {
        $("signin-error").textContent = err.message;
      }
    });
    $("signout").addEventListener("click", () => authMod.signOut(auth));
    $("refresh").addEventListener("click", () => load().catch((err) => (status.textContent = err.message)));
  }

  start().catch((err) => {
    console.error(err);
    status.textContent = "Couldn't start: " + err.message;
  });
})();
