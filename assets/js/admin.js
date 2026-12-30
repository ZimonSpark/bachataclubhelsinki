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

  function appCard(title, subtitle, when, rows, ref, extra) {
    const d = el("details", "app");
    const s = el("summary");
    const who = el("span", "who-line", title);
    if (subtitle) { who.append(" "); who.append(el("small", null, subtitle)); }
    s.append(who, el("span", "when", when));
    if (extra) { who.append(" "); who.append(extra); }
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
        const kind = a.favourite === n.date ? "favourite" : a.possible?.includes(n.date) ? "possible"
          : a.notPossible?.includes(n.date) ? "not_possible" : "unasked"; // unasked: night added after they applied, or workshop already taken then
        const label = BCH.formatDate(n.date, { day: "numeric", month: "short" });
        chips.append(el("span", `chip ${kind}`, (kind === "favourite" ? "★ " : "") + label + (kind === "unasked" ? " ?" : "")));
      });
      const sub = a.scheduledDate ? `Scheduled ${BCH.formatDate(a.scheduledDate)}` : `★ ${BCH.formatDate(a.favourite)}`;
      list.append(appCard(a.name, sub, `sent ${stamp(a.createdAt)}`, [
        ["Scheduled workshop", a.scheduledDate ? longDate(a.scheduledDate) : "not scheduled yet"],
        ["Dancers / artists", a.name],
        ["Instagram / social", a.social ? socialLink(a.social) : (a.nickname || "")],
        ["WhatsApp", whatsapp(a.whatsapp)],
        ["Compensation", a.fee ? `${a.fee} € (VAT incl.) · ${a.pair ? "pair" : "solo artist"}` : ""],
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

  function approveButton(v) {
    const b = el("button", "approve", "Approve");
    b.type = "button";
    b.title = `Approve ${v.name}: they can then log in to the volunteer area`;
    b.addEventListener("click", async (e) => {
      e.preventDefault();
      e.stopPropagation();
      b.disabled = true;
      try {
        const { fs } = await firebase();
        await fs.updateDoc(v._ref, { status: "approved", approvedAt: fs.serverTimestamp() });
        await load();
      } catch (err) {
        b.disabled = false;
        status.textContent = "Couldn't approve: " + err.message;
      }
    });
    return b;
  }

  // One line per chosen date, with its hours: "Fri, 19 Feb 2027 · all night (17:00–02:00)"
  const hoursText = (h) => (!h || h.length === BCH.hourSlots.length ? "all night" : BCH.formatHours(h));
  function bookedList(list) {
    if (!list.length) return "none yet";
    const box = el("div", "help-dates");
    list.sort(shiftOrder).forEach((s) => {
      const line = el("div", null, longDate(s.date) + " · ");
      line.append(el("span", "hours", shiftText(s) + (BCH.cancelledNights.includes(s.date) ? " (night cancelled)" : "")));
      box.append(line);
    });
    return box;
  }

  function helpDates(v, dates = v.availability || [], hoursMap = v.availabilityHours) {
    if (!dates.length) return "none";
    const box = el("div", "help-dates");
    dates.forEach((d) => {
      const h = hoursMap?.[d];
      const hours = !h || h.length === BCH.hourSlots.length ? "all night (17:00–02:00)" : BCH.formatHours(h);
      const line = el("div", null, longDate(d) + " · ");
      line.append(el("span", "hours", hours));
      box.append(line);
    });
    return box;
  }

  const roleLabel = (id) => BCH.shiftRoles.find((r) => r.id === id)?.label || id;
  const shiftText = (s) => `${roleLabel(s.role)} ${s.start}–${BCH.slotEnd(s.start)}`;
  const nightHour = (start) => { const h = +start.slice(0, 2); return h < 12 ? h + 24 : h; };
  const shiftOrder = (a, b) => a.date.localeCompare(b.date) || nightHour(a.start) - nightHour(b.start) || a.role.localeCompare(b.role);

  function renderVolunteers(docs, shifts = []) {
    const list = $("volunteer-list");
    if (!list) return;
    list.replaceChildren();
    const pending = docs.filter((v) => v.status !== "approved");
    $("volunteer-count").textContent = docs.length;
    $("volunteer-pending").textContent = pending.length ? `${pending.length} to approve` : "";
    if (!docs.length) return list.append(el("p", "empty", "No volunteer applications yet."));
    // Pending first, then the team.
    [...pending, ...docs.filter((v) => v.status === "approved")].forEach((v) => {
      const approved = v.status === "approved";
      const extra = approved ? el("span", "pill approved", "On the team") : approveButton(v);
      list.append(appCard(v.name, "", `sent ${stamp(v.createdAt)}`, [
        ["Status", approved ? `On the team (approved ${stamp(v.approvedAt)})` : "Waiting for approval"],
        ["WhatsApp", whatsapp(v.whatsapp)],
        ["Google account", v.email],
        ["Why / experience", v.why],
        ["Could help", v.availability?.length ? helpDates(v) : ""],
        ["Booked shifts", approved ? bookedList(shifts.filter((s) => s.uid === v._ref.id)) : ""],
        ["Sent", stamp(v.createdAt)],
      ], v._ref, extra));
    });
  }

  // Booked volunteer shifts on one night, in time order (changes happen in the
  // Volunteer shifts tab).
  function shiftRow(date, list, fullName) {
    const row = el("div", "cal-row volunteer");
    row.append(el("span", "cal-row-label", "Volunteers"));
    const names = el("div", "names shift-list");
    if (!list.length) names.append(el("span", "none", "no shifts booked"));
    list.forEach((s) => {
      const v = fullName[s.uid];
      const chip = el("span", "name volunteer");
      chip.append(el("span", "when", `${s.start}–${BCH.slotEnd(s.start)}`), ` ${roleLabel(s.role)} · ${v ? v.name : s.name}`);
      chip.title = v ? `${v.whatsapp}` : "";
      names.append(chip);
    });
    row.append(names);
    return row;
  }

  // ---------- volunteer shift setup (admin-shifts.html) ----------
  // Same layout as the volunteers' booking board. Tapping a shift opens/closes it;
  // tapping a job name opens/closes all its shifts that night. Saved per night in
  // clubShiftConfig/{date}.open; with no saved setup only the Door shifts are open.
  let selectedShift = null; // shift id whose panel is open, kept across reloads
  function renderShiftSetup(shifts, config, volunteers = []) {
    const root = $("shift-setup");
    const team = volunteers.filter((v) => v.status === "approved").sort((a, b) => a.name.localeCompare(b.name));
    const person = Object.fromEntries(volunteers.map((v) => [v._ref.id, v]));
    root.replaceChildren();
    const pad = (n) => String(n).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const nights = BCH.clubNights;
    const byDate = Object.fromEntries(nights.map((n) => [n.date, n]));
    const booked = Object.fromEntries(shifts.map((s) => [s._id, s]));
    const openList = (date) =>
      config[date] ? [...config[date]] : BCH.shiftRoles.flatMap((r) => r.starts.filter((st) => r.id === "door").map((st) => BCH.shiftKey(r.id, st)));

    async function save(date, open) {
      status.textContent = "Saving…";
      try {
        const { db, fs } = await firebase();
        await fs.setDoc(fs.doc(db, "clubShiftConfig", date), { open: [...new Set(open)].sort() });
        config[date] = [...new Set(open)];
        status.textContent = "";
        renderShiftSetup(shifts, config, volunteers);
      } catch (err) {
        status.textContent = "Couldn't save: " + err.message;
      }
    }

    // Assign: shift + lock in one batch. The lock (one per volunteer per night) can't
    // be overwritten, so someone who already has a shift that night is refused.
    async function assign(date, role, start, v) {
      status.textContent = "Saving…";
      try {
        const { db, fs } = await firebase();
        const id = BCH.shiftId(date, role, start);
        const uid = v._ref.id;
        const batch = fs.writeBatch(db);
        batch.set(fs.doc(db, "clubShifts", id), {
          date, role, start, uid, name: v.name.trim().split(/\s+/)[0], createdAt: fs.serverTimestamp(), assigned: true,
        });
        batch.set(fs.doc(db, "clubShiftLocks", `${date}_${uid}`), { shiftId: id, uid, date });
        await batch.commit();
        await load();
      } catch (err) {
        status.textContent = "Couldn't assign the shift: " + err.message;
      }
    }
    async function unassign(s) {
      status.textContent = "Saving…";
      try {
        const { db, fs } = await firebase();
        const batch = fs.writeBatch(db);
        batch.delete(s._ref);
        batch.delete(fs.doc(db, "clubShiftLocks", `${s.date}_${s.uid}`));
        await batch.commit();
        await load();
      } catch (err) {
        status.textContent = "Couldn't remove the volunteer: " + err.message;
      }
    }

    // Panel under a night's shifts for the selected shift: open/close, assign, remove.
    function shiftPanel(date, role, st, isOpen, open) {
      const key = BCH.shiftKey(role.id, st);
      const b = booked[BCH.shiftId(date, role.id, st)];
      const panel = el("div", "shift-panel");
      const top = el("div", "panel-top");
      top.append(el("strong", null, `${role.label} ${st}–${BCH.slotEnd(st)}`), el("span", "panel-state", isOpen ? "Open for booking" : "Closed for booking"));
      const done = el("button", "panel-close", "Done");
      done.type = "button";
      done.addEventListener("click", () => { selectedShift = null; renderShiftSetup(shifts, config, volunteers); });
      top.append(done);
      panel.append(top);

      const actions = el("div", "panel-actions");
      const toggle = el("button", "btn small ghost", isOpen ? "Close this shift" : "Open this shift");
      toggle.type = "button";
      toggle.addEventListener("click", () => save(date, isOpen ? open.filter((k) => k !== key) : [...open, key]));
      actions.append(toggle);

      if (b) {
        const v = person[b.uid];
        const who = el("span", "panel-who", `Booked by ${v ? v.name : b.name}` + (b.assigned ? " (assigned by you)" : ""));
        const rm = el("button", "btn small danger", "Remove from shift");
        rm.type = "button";
        rm.addEventListener("click", () => {
          if (!rm.classList.contains("armed")) {
            rm.classList.add("armed");
            rm.textContent = `Tap again to remove ${b.name}`;
            setTimeout(() => { rm.classList.remove("armed"); rm.textContent = "Remove from shift"; }, 4000);
            return;
          }
          unassign(b);
        });
        actions.append(who, rm);
      } else if (!team.length) {
        actions.append(el("span", "panel-who", "No approved volunteers yet."));
      } else {
        const busy = Object.fromEntries(shifts.filter((x) => x.date === date).map((x) => [x.uid, x]));
        const pick = el("select", "panel-pick");
        pick.append(new Option("Assign a volunteer…", ""));
        team.forEach((v) => {
          const has = busy[v._ref.id];
          const o = new Option(has ? `${v.name} (has ${shiftText(has)})` : v.name, v._ref.id);
          o.disabled = !!has;
          pick.append(o);
        });
        const go = el("button", "btn small", "Assign");
        go.type = "button";
        go.addEventListener("click", () => {
          const v = team.find((x) => x._ref.id === pick.value);
          if (v) assign(date, role.id, st, v);
          else pick.focus();
        });
        actions.append(pick, go);
      }
      panel.append(actions);
      if (!isOpen && !b) panel.append(el("p", "panel-note", "You can assign someone even while the shift is closed."));
      return panel;
    }

    const first = BCH.parseDate(nights[0].date);
    const last = BCH.parseDate(nights[nights.length - 1].date);
    const start = new Date(first.getFullYear(), first.getMonth(), 1);
    const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
    while (start.getDay() !== 5) start.setDate(start.getDate() + 1);
    let month;
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
      if (!month || d.getDate() <= 7) {
        month = el("div", "cal-month");
        month.append(el("div", "cal-title", d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })));
        root.append(month);
      }
      const date = iso(d);
      const n = byDate[date];
      const dayBox = el("span", "fri-date");
      dayBox.append(el("span", "dnum", String(d.getDate())), el("span", "dname", "Fri"));
      if (!n) {
        const row = el("div", "fri-row no-party");
        row.append(dayBox, el("div", "fri-info", "No club night"));
        month.append(row);
        continue;
      }
      const open = openList(date);
      const card = el("div", "night-shifts setup");
      const head = el("div", "night-shifts-head");
      const info = el("span", "fri-info", `Club night #${n.n}`);
      if (n.note) info.append(el("small", null, n.note));
      const count = BCH.shiftRoles.reduce((k, r) => k + r.starts.filter((st) => open.includes(BCH.shiftKey(r.id, st))).length, 0);
      const nBooked = shifts.filter((s) => s.date === date).length;
      head.append(dayBox, info, el("span", "my-shift", `${count} open · ${nBooked} booked`));
      card.append(head);

      BCH.shiftRoles.forEach((role) => {
        const line = el("div", "role-line");
        const keys = role.starts.map((st) => BCH.shiftKey(role.id, st));
        const allOpen = keys.every((k) => open.includes(k));
        const label = el("button", "role-label role-toggle" + (allOpen ? " on" : ""), role.label);
        label.type = "button";
        label.title = allOpen ? `Close all ${role.label} shifts on this night` : `Open all ${role.label} shifts on this night`;
        label.addEventListener("click", () =>
          save(date, allOpen ? open.filter((k) => !keys.includes(k)) : [...open, ...keys]));
        const slots = el("div", "role-slots");
        role.starts.forEach((st) => {
          const key = BCH.shiftKey(role.id, st);
          const isOpen = open.includes(key);
          const b = booked[BCH.shiftId(date, role.id, st)];
          const id = BCH.shiftId(date, role.id, st);
          const btn = el("button", "shift " + (isOpen ? "is-open" : "is-closed") + (b ? " has-booking" : "") + (selectedShift === id ? " selected" : ""));
          btn.type = "button";
          btn.append(el("span", "t", `${st}–${BCH.slotEnd(st)}`), el("span", "who", b ? b.name : isOpen ? "Open" : "Closed"));
          btn.title = (isOpen ? "Open" : "Closed") + (b ? ` · booked by ${b.name}` : "") + " · tap for options";
          btn.addEventListener("click", () => {
            selectedShift = selectedShift === id ? null : id;
            renderShiftSetup(shifts, config, volunteers);
          });
          slots.append(btn);
        });
        line.append(label, slots);
        card.append(line);
        const sel = role.starts.find((st) => BCH.shiftId(date, role.id, st) === selectedShift);
        if (sel) card.append(shiftPanel(date, role, sel, open.includes(BCH.shiftKey(role.id, sel)), open));
      });
      month.append(card);
    }
  }

  // ---------- calendar (admin-calendar.html) ----------
  // Every Friday of the season grouped by month; each club night lists the artists
  // who picked it as Favourite or Possible, plus birthday dances booked for it.
  function renderCalendar(artists, birthdays, volunteers = [], shifts = []) {
    const fullName = Object.fromEntries(volunteers.map((v) => [v._ref.id, v]));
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

    const short = (iso) => BCH.formatDate(iso, { day: "numeric", month: "short" });
    function artistRow(label, kind, people, date) {
      const row = el("div", `cal-row ${kind}`);
      row.append(el("span", "cal-row-label", label));
      const names = el("div", "names");
      if (!people.length) names.append(el("span", "none", "nobody yet"));
      people.forEach((a) => {
        const chip = el("button", `name ${kind} pick`, a.name);
        chip.type = "button";
        if (a.scheduledDate === date) {
          chip.classList.add("is-scheduled");
          chip.title = `Scheduled for this night · ${a.social} · ${a.whatsapp}`;
        } else if (a.scheduledDate) {
          chip.classList.add("elsewhere");
          chip.append(el("small", null, ` (on ${short(a.scheduledDate)})`));
          chip.title = `Already scheduled on ${short(a.scheduledDate)}. Press to move them to this night.`;
        } else {
          chip.title = `Press to schedule for this night · ${a.social} · ${a.whatsapp}`;
        }
        chip.addEventListener("click", () => schedule(a, date, artists));
        names.append(chip);
      });
      row.append(names);
      return row;
    }

    function workshopRow(date) {
      const row = el("div", "cal-row workshop");
      row.append(el("span", "cal-row-label", "Workshop"));
      const box = el("div", "names");
      const a = artists.find((x) => x.scheduledDate === date);
      if (!a) {
        box.append(el("span", "none", "not scheduled yet. Press a name below."));
      } else {
        const chip = el("span", "name scheduled", a.name);
        chip.title = `${a.social} · ${a.whatsapp}`;
        const x = el("button", "unschedule", "\u2715");
        x.type = "button";
        x.title = `Remove ${a.name} from this night`;
        x.setAttribute("aria-label", `Remove ${a.name} from this night`);
        x.addEventListener("click", () => schedule(a, null, artists));
        chip.append(x);
        box.append(chip);
      }
      row.append(box);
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
      // Once a workshop is scheduled, the other candidates are hidden (remove it with
      // ✕ to see them again).
      const booked = artists.some((a) => a.scheduledDate === date);
      const tally = el("div", "tally");
      tally.append(
        el("span", "t-fav", `${favs.length} fav`),
        el("span", "t-pos", `${poss.length} possible`),
        el("span", "t-bday", `${bdays.length} birthday${bdays.length === 1 ? "" : "s"}`),
        el("span", "t-vol", (() => { const k = shifts.filter((s) => s.date === date).length; return `${k} shift${k === 1 ? "" : "s"} booked`; })()),
      );
      head.append(tally);
      if (booked) card.classList.add("has-workshop");
      card.append(head, workshopRow(date));
      if (!booked) card.append(artistRow("Favourite", "favourite", favs, date), artistRow("Possible", "possible", poss, date));
      card.append(nameRow("Birthday", "birthday", bdays, (b) => b.birthdayName, (b) => `Song: ${b.song}`));
      card.append(shiftRow(date, shifts.filter((s) => s.date === date).sort(shiftOrder), fullName));
      grid.append(card);
    }
  }

  // Puts artist `a` on `date` (or takes them off with date = null).
  // Whoever was on that night before is taken off it.
  async function schedule(a, date, artists) {
    const { fs } = await firebase();
    status.textContent = "Saving…";
    try {
      const writes = [];
      if (date) {
        artists
          .filter((x) => x !== a && x.scheduledDate === date)
          .forEach((x) => writes.push(fs.updateDoc(x._ref, { scheduledDate: fs.deleteField() })));
      }
      writes.push(fs.updateDoc(a._ref, { scheduledDate: date || fs.deleteField() }));
      await Promise.all(writes);
      await load();
    } catch (err) {
      console.error(err);
      status.textContent = "Couldn't save: " + err.message;
    }
  }

  // clubTeam/{uid} = { name } for every approved volunteer (what volunteers see on the
  // Perks tab). Brought in line on every admin load: new approvals added, deleted or
  // renamed volunteers fixed.
  async function syncTeam(volunteers) {
    const { db, fs } = await firebase();
    const snap = await fs.getDocs(fs.collection(db, "clubTeam"));
    const have = Object.fromEntries(snap.docs.map((d) => [d.id, d.data().name]));
    const want = Object.fromEntries(volunteers.filter((v) => v.status === "approved").map((v) => [v._ref.id, BCH.teamName(v.name)]));
    const writes = [];
    for (const [uid, name] of Object.entries(want)) if (have[uid] !== name) writes.push(fs.setDoc(fs.doc(db, "clubTeam", uid), { name }));
    for (const uid of Object.keys(have)) if (!(uid in want)) writes.push(fs.deleteDoc(fs.doc(db, "clubTeam", uid)));
    await Promise.all(writes);
  }

  // clubPublic/workshops = { taken: [dates] }: the nights that have an artist, without names.
  // The artist form shows them as "Workshop assigned". Brought in line on every admin load,
  // so also right after scheduling, unscheduling or deleting an artist.
  async function syncTakenWorkshops(artists) {
    const { db, fs } = await firebase();
    const ref = fs.doc(db, "clubPublic", "workshops");
    const want = [...new Set(artists.map((a) => a.scheduledDate).filter(Boolean))].sort();
    const snap = await fs.getDoc(ref);
    const have = snap.exists() ? snap.data().taken || [] : [];
    if (want.join() !== have.join()) await fs.setDoc(ref, { taken: want });
  }

  // ---------- perks (admin-perks.html): the volunteers' Perks chart, full names ----------
  function renderAdminPerks(volunteers, shifts) {
    const team = Object.fromEntries(volunteers.filter((v) => v.status === "approved").map((v) => [v._ref.id, v.name]));
    const list = BCH.perkPeople(team, shifts);
    BCH.renderPerks($("perk-board"), list, null);
    const summary = $("perk-summary");
    summary.replaceChildren();
    BCH.perks.forEach((k) => {
      const who = list.filter((p) => p.done >= k.hours).map((p) => p.name);
      const line = el("p", "perk-earned");
      line.append(el("strong", null, `${k.label} (${k.hours} h): `), who.length ? who.join(", ") : el("span", "none", "nobody yet"));
      summary.append(line);
    });
  }

  async function load() {
    const { db, fs } = await firebase();
    status.textContent = "Loading applications…";
    const newestFirst = (snap) =>
      snap.docs.map((d) => ({ ...d.data(), _ref: d.ref })).sort((a, b) => (b.createdAt?.toMillis() ?? 0) - (a.createdAt?.toMillis() ?? 0));
    const [artists, birthdays, volunteers, shifts, shiftConfig] = await Promise.all([
      fs.getDocs(fs.collection(db, "clubArtistApplications")).then(newestFirst),
      fs.getDocs(fs.collection(db, "clubBirthdayDances")).then(newestFirst),
      fs.getDocs(fs.collection(db, "clubVolunteers")).then(newestFirst),
      fs.getDocs(fs.collection(db, "clubShifts")).then((snap) => snap.docs.map((d) => ({ ...d.data(), _id: d.id, _ref: d.ref }))),
      fs.getDocs(fs.collection(db, "clubShiftConfig")).then((snap) => Object.fromEntries(snap.docs.map((d) => [d.id, d.data().open || []]))),
    ]);
    syncTeam(volunteers).catch((err) => console.error("team sync", err));
    const takenSync = syncTakenWorkshops(artists);
    if ($("artist-list")) {
      renderArtists(artists);
      renderBirthdays(birthdays);
      renderVolunteers(volunteers, shifts);
    }
    if ($("calendar")) renderCalendar(artists, birthdays, volunteers, shifts);
    if ($("shift-setup")) renderShiftSetup(shifts, shiftConfig, volunteers);
    if ($("perk-board")) renderAdminPerks(volunteers, shifts);
    $("updated").textContent = "Updated " + new Date().toLocaleTimeString("en-GB", { hour: "2-digit", minute: "2-digit" });
    status.textContent = "";
    $("data-view").hidden = false;
    takenSync.catch((err) => {
      console.error("taken workshops sync", err);
      status.textContent = "Couldn't update the assigned nights on the artist form. Press Refresh to try again.";
    });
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
