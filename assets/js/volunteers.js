// Volunteer pages: application form (volunteer-apply.html) and the
// volunteer area with shift sign-up (volunteer.html). Both use Google sign-in;
// each volunteer's document in clubVolunteers is keyed by their Firebase uid.
(() => {
  const SDK = "https://www.gstatic.com/firebasejs/10.13.2/";
  const page = document.body.dataset.page;
  const $ = (id) => document.getElementById(id);
  const all = (sel) => document.querySelectorAll(sel);
  const status = $("status");

  let fb;
  async function firebase() {
    if (fb) return fb;
    const { initializeApp } = await import(SDK + "firebase-app.js");
    const authMod = await import(SDK + "firebase-auth.js");
    const fs = await import(SDK + "firebase-firestore.js");
    const app = initializeApp(BCH.firebase, "bch-volunteers");
    fb = { auth: authMod.getAuth(app), authMod, db: fs.getFirestore(app), fs };
    return fb;
  }

  const show = (id, on) => { const e = $(id); if (e) e.hidden = !on; };
  const nightLabel = (n) => BCH.formatDate(n.date, { weekday: "short", day: "numeric", month: "short" });

  // ---------- sign-in / sign-out buttons ----------
  async function signIn() {
    const { auth, authMod } = await firebase();
    const provider = new authMod.GoogleAuthProvider();
    provider.setCustomParameters({ prompt: "select_account" });
    all("[data-signin-error]").forEach((e) => (e.textContent = ""));
    try {
      await authMod.signInWithPopup(auth, provider);
    } catch (err) {
      if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") {
        return authMod.signInWithRedirect(auth, provider);
      }
      if (err.code === "auth/popup-closed-by-user" || err.code === "auth/cancelled-popup-request") return;
      all("[data-signin-error]").forEach((e) => (e.textContent = err.message));
    }
  }
  all("[data-signin]").forEach((b) => b.addEventListener("click", signIn));
  all("[data-signout]").forEach((b) =>
    b.addEventListener("click", async () => {
      const { auth, authMod } = await firebase();
      authMod.signOut(auth);
    })
  );

  // ---------- application form ----------
  function setupApplyForm(user, ref) {
    const form = $("vol-form");
    const errorBox = $("form-error");
    const btn = $("submit-btn");
    const field = (n) => form.querySelector(`[data-field="${n}"]`);
    const val = (n) => (form.elements[n].value || "").trim();

    if (!form.dataset.ready) {
      form.dataset.ready = "1";
      form.addEventListener("input", (e) => {
        e.target.closest("[data-field]")?.classList.remove("invalid");
        errorBox.textContent = "";
      });
    }
    if (!form.elements.name.value && user.displayName) form.elements.name.value = user.displayName;

    form.onsubmit = async (e) => {
      e.preventDefault();
      errorBox.textContent = "";
      let ok = true;
      ok &= BCH.setInvalid(field("name"), !val("name"));
      ok &= BCH.setInvalid(field("whatsapp"), !BCH.validPhone(val("whatsapp")));
      ok &= BCH.setInvalid(field("why"), !val("why"));
      ok &= BCH.setInvalid(field("consent"), !form.consent.checked);
      if (!ok) {
        errorBox.textContent = "Please fill in the highlighted parts.";
        form.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
        return;
      }
      btn.disabled = true;
      btn.textContent = "Sending…";
      try {
        const { fs } = await firebase();
        await fs.setDoc(ref, {
          name: val("name"),
          whatsapp: val("whatsapp"),
          email: user.email,
          why: val("why"),
          status: "pending",
          createdAt: fs.serverTimestamp(),
        });
        form.hidden = true;
        show("success", true);
        window.scrollTo({ top: 0, behavior: "smooth" });
      } catch (err) {
        console.error(err);
        errorBox.textContent =
          err.code === "permission-denied"
            ? "This Google account has already applied. Log in on the volunteer page to see your status."
            : "Couldn't send: " + err.message;
        btn.disabled = false;
        btn.textContent = "Send application";
      }
    };
    form.hidden = false;
  }

  // ---------- volunteer area: shift booking ----------
  // Every Friday of the season grouped by month; no-party Fridays are greyed out.
  // Each club night lists its 1-hour shifts per role (BCH.shiftRoles): Free, taken
  // (with the volunteer's first name) or Yours. One volunteer per shift and one
  // shift per volunteer per night; the database rules enforce both.
  let unsubscribe;
  function setupShifts(data, user) {
    $("vol-name").textContent = data.name;
    const board = $("shifts");
    const note = $("shift-status");
    const firstName = data.name.trim().split(/\s+/)[0].slice(0, 40);
    const roleLabel = Object.fromEntries(BCH.shiftRoles.map((r) => [r.id, r.label]));
    const slotText = (s) => `${s}–${BCH.slotEnd(s)}`;
    let shifts = {}; // shiftId -> data
    let team = {}; // uid -> display name (clubTeam)
    let config = {}; // date -> open shift keys (see BCH.shiftOpen)
    let armed = null; // shiftId waiting for a second tap to cancel
    let busy = false;

    const pad = (x) => String(x).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const nights = BCH.clubNights;
    const byDate = Object.fromEntries(nights.map((n) => [n.date, n]));
    const first = BCH.parseDate(nights[0].date);
    const last = BCH.parseDate(nights[nights.length - 1].date);
    const bookingClosed = (date) => Date.now() >= new Date(`${date}T17:00:00+02:00`).getTime();
    const canCancel = (date) => Date.now() < BCH.shiftCancelDeadline(date);

    function render() {
      const mine = Object.entries(shifts).filter(([, s]) => s.uid === user.uid);
      const myNight = Object.fromEntries(mine.map(([id, s]) => [s.date, id]));
      board.replaceChildren();
      const start = new Date(first.getFullYear(), first.getMonth(), 1);
      const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
      while (start.getDay() !== 5) start.setDate(start.getDate() + 1);
      let month;
      for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
        if (!month || d.getDate() <= 7) {
          month = document.createElement("div");
          month.className = "cal-month";
          month.innerHTML = `<div class="cal-title">${d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>`;
          board.append(month);
        }
        const date = iso(d);
        const n = byDate[date];
        const dayBox = `<span class="fri-date"><span class="dnum">${d.getDate()}</span><span class="dname">Fri</span></span>`;
        if (!n) {
          const row = document.createElement("div");
          row.className = "fri-row no-party";
          row.innerHTML = dayBox + `<div class="fri-info">No club night</div>`;
          month.append(row);
          continue;
        }
        const myId = myNight[date];
        const closed = bookingClosed(date);
        const card = document.createElement("div");
        card.className = "night-shifts" + (myId ? " booked" : "") + (closed ? " is-closed" : "");
        const head = document.createElement("div");
        head.className = "night-shifts-head";
        head.innerHTML =
          dayBox +
          `<span class="fri-info">Club night #${n.n}${n.note ? `<small>${n.note}</small>` : ""}</span>` +
          `<span class="my-shift">${
            myId
              ? `Your shift: ${roleLabel[shifts[myId].role]} ${slotText(shifts[myId].start)}`
              : closed ? "Closed" : "No shift booked"
          }</span>`;
        card.append(head);

        let shown = 0;
        BCH.shiftRoles.forEach((role) => {
          // Only shifts the admin opened, plus any already booked.
          const starts = role.starts.filter((s) => BCH.shiftOpen(config, date, role.id, s) || shifts[BCH.shiftId(date, role.id, s)]);
          if (!starts.length) return;
          shown += starts.length;
          const line = document.createElement("div");
          line.className = "role-line";
          line.innerHTML = `<span class="role-label">${role.label}</span>`;
          const slots = document.createElement("div");
          slots.className = "role-slots";
          starts.forEach((s) => {
            const id = BCH.shiftId(date, role.id, s);
            const taken = shifts[id];
            const b = document.createElement("button");
            b.type = "button";
            b.dataset.id = id;
            b.className = "shift";
            const time = `<span class="t">${slotText(s)}</span>`;
            if (taken && taken.uid === user.uid) {
              b.classList.add("mine");
              if (armed === id) {
                b.classList.add("armed");
                b.innerHTML = time + `<span class="who">Tap again to cancel</span>`;
              } else {
                b.innerHTML = time + `<span class="who">Yours</span>`;
              }
              b.disabled = !canCancel(date);
              b.title = canCancel(date)
                ? "Your shift. Tap to cancel it."
                : `It's less than ${BCH.shiftCancelHours} hours before the night: message Simon to cancel.`;
            } else if (taken) {
              b.classList.add("taken");
              b.innerHTML = time + `<span class="who">${escapeHtml(taken.name)}</span>`;
              b.disabled = true;
              b.title = `Taken by ${taken.name}`;
            } else {
              b.classList.add("free");
              b.innerHTML = time + `<span class="who">Free</span>`;
              b.disabled = closed || Boolean(myId);
              b.title = myId ? "You already have a shift this night." : closed ? "Booking is closed for this night." : `Book ${role.label} ${slotText(s)}`;
            }
            slots.append(b);
          });
          line.append(slots);
          card.append(line);
        });
        if (!shown) {
          const empty = document.createElement("p");
          empty.className = "no-shifts";
          empty.textContent = "No shifts open yet for this night.";
          card.append(empty);
        }
        month.append(card);
      }
      renderPerks();
      note.textContent = mine.length
        ? `You have ${mine.length} shift${mine.length === 1 ? "" : "s"} booked. You can cancel until ${BCH.shiftCancelHours} hours before the night.`
        : "You haven't booked any shifts yet.";
    }

    // Perks tab: one row per team member, a bar of hours volunteered (bright = done,
    // faint = booked and still to come) crossing a line at each perk.
    function renderPerks() {
      const box = $("perk-board");
      if (!box) return;
      const now = Date.now();
      const people = {};
      for (const [uid, name] of Object.entries(team)) people[uid] = { uid, name, done: 0, booked: 0 };
      for (const s of Object.values(shifts)) {
        if (!people[s.uid] && s.uid !== user.uid) continue; // only the current team
        const p = (people[s.uid] ||= { uid: s.uid, name: s.name, done: 0, booked: 0 });
        if (BCH.shiftEnd(s.date, s.start) <= now) p.done++; else p.booked++;
      }
      if (people[user.uid]) people[user.uid].name = BCH.teamName(data.name);
      else people[user.uid] = { uid: user.uid, name: BCH.teamName(data.name), done: 0, booked: 0 };
      const list = Object.values(people).sort((a, b) => b.done - a.done || b.booked - a.booked || a.name.localeCompare(b.name));
      const top = BCH.perks[BCH.perks.length - 1].hours;
      const scale = Math.max(top + 2, ...list.map((p) => p.done + p.booked));
      const pct = (h) => `${(Math.min(h, scale) / scale) * 100}%`;

      box.replaceChildren();
      const head = document.createElement("div");
      head.className = "perk-row perk-head";
      head.innerHTML = `<span class="perk-name"></span><div class="perk-track">${BCH.perks
        .map((k) => `<span class="perk-mark" style="left:${pct(k.hours)}"><b>${k.hours} h</b>${escapeHtml(k.label)}</span>`)
        .join("")}</div>`;
      box.append(head);
      list.forEach((p) => {
        const row = document.createElement("div");
        row.className = "perk-row" + (p.uid === user.uid ? " me" : "");
        const got = BCH.perks.filter((k) => p.done >= k.hours).length;
        row.title = `${p.name}: ${p.done} h done` + (p.booked ? `, ${p.booked} h booked` : "");
        row.innerHTML =
          `<span class="perk-name">${escapeHtml(p.name)}${p.uid === user.uid ? " <small>(you)</small>" : ""}</span>` +
          `<div class="perk-track">` +
          BCH.perks.map((k) => `<span class="perk-line${p.done >= k.hours ? " reached" : ""}" style="left:${pct(k.hours)}"></span>`).join("") +
          `<span class="perk-bar planned" style="width:${pct(p.done + p.booked)}"></span>` +
          `<span class="perk-bar done" style="width:${pct(p.done)}"></span>` +
          `<span class="perk-hours">${p.done} h</span>` +
          `</div>`;
        row.dataset.perks = got;
        box.append(row);
      });
      const me = people[user.uid];
      const next = BCH.perks.find((k) => me.done < k.hours);
      const got = BCH.perks.filter((k) => me.done >= k.hours).map((k) => k.label);
      $("perk-status").textContent =
        (got.length ? `You've earned: ${got.join(", ")}. ` : "") +
        (next ? `${next.hours - me.done} more hour${next.hours - me.done === 1 ? "" : "s"} to your ${next.label.toLowerCase()}.` : "You've unlocked every perk. Thank you!");
    }

    board.onclick = async (e) => {
      const b = e.target.closest("button.shift");
      if (!b || b.disabled || busy) return;
      const id = b.dataset.id;
      const [date, role, hh] = id.split("_");
      const start = `${hh}:00`;
      const { db, fs } = await firebase();
      const shiftRef = fs.doc(db, "clubShifts", id);
      const lockRef = fs.doc(db, "clubShiftLocks", `${date}_${user.uid}`);

      if (b.classList.contains("mine")) {
        if (armed !== id) {
          armed = id;
          render();
          setTimeout(() => { if (armed === id) { armed = null; render(); } }, 4000);
          return;
        }
        armed = null;
        busy = true;
        note.textContent = "Cancelling…";
        try {
          const batch = fs.writeBatch(db);
          batch.delete(shiftRef);
          batch.delete(lockRef);
          await batch.commit();
          note.textContent = "Shift cancelled.";
        } catch (err) {
          console.error(err);
          note.textContent = "Couldn't cancel: " + (err.code === "permission-denied"
            ? `it's less than ${BCH.shiftCancelHours} hours before the night. Message Simon.` : err.message);
        }
        busy = false;
        return;
      }

      busy = true;
      note.textContent = "Booking…";
      try {
        const batch = fs.writeBatch(db);
        batch.set(shiftRef, { date, role, start, uid: user.uid, name: firstName, createdAt: fs.serverTimestamp() });
        batch.set(lockRef, { shiftId: id, uid: user.uid, date });
        await batch.commit();
        note.textContent = `Booked: ${roleLabel[role]} ${slotText(start)} on ${BCH.formatDate(date, { weekday: "short", day: "numeric", month: "short" })}.`;
      } catch (err) {
        console.error(err);
        note.textContent = err.code === "permission-denied"
          ? "Couldn't book: someone just took this shift, or you already have a shift that night."
          : "Couldn't book: " + err.message;
      }
      busy = false;
    };

    // Live updates: shifts booked by others, and shifts the admin opens or
    // closes, appear straight away.
    firebase().then(({ db, fs }) => {
      if (unsubscribe) unsubscribe();
      const stopConfig = fs.onSnapshot(
        fs.collection(db, "clubShiftConfig"),
        (snap) => {
          config = Object.fromEntries(snap.docs.map((doc) => [doc.id, doc.data().open || []]));
          render();
        },
        (err) => console.error(err)
      );
      const stopShifts = fs.onSnapshot(
        fs.collection(db, "clubShifts"),
        (snap) => {
          shifts = Object.fromEntries(snap.docs.map((doc) => [doc.id, doc.data()]));
          render();
        },
        (err) => {
          console.error(err);
          note.textContent = "Couldn't load the shifts: " + err.message;
        }
      );
      const stopTeam = fs.onSnapshot(
        fs.collection(db, "clubTeam"),
        (snap) => {
          team = Object.fromEntries(snap.docs.map((doc) => [doc.id, doc.data().name]));
          renderPerks();
        },
        (err) => console.error(err)
      );
      unsubscribe = () => { stopConfig(); stopShifts(); stopTeam(); };
    });
    render();
    show("team", true);
  }

  // Shifts / Perks tabs in the volunteer area.
  document.querySelectorAll('.vol-tabs [role="tab"]').forEach((tab) => {
    tab.addEventListener("click", () => {
      document.querySelectorAll('.vol-tabs [role="tab"]').forEach((t) => {
        const on = t === tab;
        t.setAttribute("aria-selected", on);
        $(t.getAttribute("aria-controls")).hidden = !on;
      });
    });
  });

  const escapeHtml = (t) => String(t).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));

  // ---------- react to sign-in state ----------
  async function start() {
    const { auth, authMod, db, fs } = await firebase();
    authMod.getRedirectResult(auth).catch(() => {});
    authMod.onAuthStateChanged(auth, async (user) => {
      if (unsubscribe) { unsubscribe(); unsubscribe = null; }
      ["vol-form", "success", "no-application", "pending", "team"].forEach((id) => show(id, false));
      status.textContent = "";
      if (!user) {
        show("signin-view", true);
        return;
      }
      show("signin-view", false);
      all("[data-email]").forEach((e) => (e.textContent = user.email));
      status.textContent = "Loading…";
      const ref = fs.doc(db, "clubVolunteers", user.uid);
      let snap;
      try {
        snap = await fs.getDoc(ref);
      } catch (err) {
        console.error(err);
        status.textContent = "Couldn't load your details: " + err.message;
        return;
      }
      status.textContent = "";
      const data = snap.exists() ? snap.data() : null;

      if (page === "apply") {
        if (!data) return setupApplyForm(user, ref);
        status.innerHTML =
          data.status === "approved"
            ? 'You\'re already on the team! Go to the <a href="volunteer.html">volunteer area</a>.'
            : 'You\'ve already applied with this Google account. We\'ll contact you on WhatsApp. ' +
              'You can check your status in the <a href="volunteer.html">volunteer area</a>.';
        return;
      }
      if (!data) return show("no-application", true);
      if (data.status !== "approved") return show("pending", true);
      setupShifts(data, user);
    });
  }

  if (page === "apply" || page === "team") {
    start().catch((err) => {
      console.error(err);
      status.textContent = "Couldn't start: " + err.message;
    });
  }
})();
