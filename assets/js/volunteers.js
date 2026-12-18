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
  // ---------- shared date picker ----------
  // Every Friday of the season grouped by month, like a calendar. Club nights get a
  // switch; switched on = the whole night, and tapping hours (17:00–02:00) narrows it
  // down (selected hours turn green). Fridays without a club night are greyed out.
  //   opts.prefix   id prefix (two pickers never share a page, but keep ids unique)
  //   opts.label    aria label start, e.g. "I could help on"
  //   opts.note     (date) => extra line under the club night, or ""
  //   opts.locked   (date) => true to disable the switch (e.g. past nights)
  //   opts.onChange () => called after any change by the user
  // Returns { read(): { dates, hours }, set(dates, hours) }.
  function datePicker(box, opts = {}) {
    const nights = BCH.clubNights;
    const byDate = Object.fromEntries(nights.map((n) => [n.date, n]));
    const pad = (x) => String(x).padStart(2, "0");
    const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
    const first = BCH.parseDate(nights[0].date);
    const last = BCH.parseDate(nights[nights.length - 1].date);
    const start = new Date(first.getFullYear(), first.getMonth(), 1);
    const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
    while (start.getDay() !== 5) start.setDate(start.getDate() + 1);
    const prefix = opts.prefix || "dp";

    box.replaceChildren();
    let month;
    for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
      if (!month || d.getDate() <= 7) {
        month = document.createElement("div");
        month.className = "cal-month";
        month.innerHTML = `<div class="cal-title">${d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>`;
        box.append(month);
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
      const note = opts.note ? opts.note(date) : "";
      const locked = opts.locked ? opts.locked(date) : false;
      const row = document.createElement("div");
      row.className = "vol-date" + (locked ? " locked" : "");
      row.dataset.date = date;
      row.innerHTML =
        `<label class="vol-date-head">` + dayBox +
        `<span class="fri-info">Club night #${n.n}${n.note ? `<small>${n.note}</small>` : ""}` +
        `${note ? `<small class="extra">${note}</small>` : ""}</span>` +
        `<span class="vol-date-hours" aria-live="polite"></span>` +
        `<input type="checkbox" class="day-toggle" value="${date}"${locked ? " disabled" : ""} ` +
        `aria-label="${opts.label || "Select"} ${nightLabel(n)}">` +
        `<span class="knob" aria-hidden="true"></span></label>` +
        `<div class="slots" role="group" aria-label="Hours on ${nightLabel(n)}" hidden>` +
        BCH.hourSlots.map((h) => {
          const id = `${prefix}-${date}-${h.slice(0, 2)}`;
          return `<input type="checkbox" id="${id}" value="${h}"${locked ? " disabled" : ""}><label for="${id}">${h}–${BCH.slotEnd(h)}</label>`;
        }).join("") +
        `</div>`;
      month.append(row);
    }

    const refresh = (row) => {
      const on = row.querySelector(".day-toggle").checked;
      const picked = [...row.querySelectorAll(".slots input:checked")].map((i) => i.value);
      row.classList.toggle("on", on);
      row.querySelector(".slots").hidden = !on;
      row.querySelector(".vol-date-hours").textContent =
        !on ? "" : !picked.length || picked.length === BCH.hourSlots.length ? "all night" : BCH.formatHours(picked);
    };

    box.addEventListener("change", (e) => {
      const row = e.target.closest(".vol-date");
      if (!row) return;
      // Switching a night on or off starts with no hours picked (= the whole night).
      if (e.target.classList.contains("day-toggle")) row.querySelectorAll(".slots input").forEach((s) => (s.checked = false));
      refresh(row);
      opts.onChange && opts.onChange();
    });

    return {
      read() {
        const dates = [...box.querySelectorAll(".day-toggle:checked")].map((i) => i.value);
        const hours = Object.fromEntries(
          dates.map((d) => {
            const picked = [...box.querySelectorAll(`.vol-date[data-date="${d}"] .slots input:checked`)].map((i) => i.value);
            return [d, picked.length ? picked : [...BCH.hourSlots]]; // nothing picked = the whole night
          })
        );
        return { dates, hours };
      },
      set(dates = [], hours = {}) {
        box.querySelectorAll(".vol-date").forEach((row) => {
          const d = row.dataset.date;
          const on = dates.includes(d);
          const h = hours[d];
          const whole = !h || h.length === BCH.hourSlots.length;
          row.querySelector(".day-toggle").checked = on;
          row.querySelectorAll(".slots input").forEach((s) => (s.checked = on && !whole && h.includes(s.value)));
          refresh(row);
        });
      },
    };
  }

  let picker;
  function setupApplyForm(user, ref) {
    const form = $("vol-form");
    const grid = $("date-list");
    const errorBox = $("form-error");
    const btn = $("submit-btn");
    const field = (n) => form.querySelector(`[data-field="${n}"]`);
    const val = (n) => (form.elements[n].value || "").trim();

    if (!grid.childElementCount) {
      picker = datePicker(grid, { prefix: "av", label: "I could help on" });
      form.addEventListener("input", (e) => {
        e.target.closest("[data-field]")?.classList.remove("invalid");
        errorBox.textContent = "";
      });
    }
    if (!form.elements.name.value && user.displayName) form.elements.name.value = user.displayName;

    form.onsubmit = async (e) => {
      e.preventDefault();
      errorBox.textContent = "";
      const { dates: availability, hours: availabilityHours } = picker.read();
      let ok = true;
      ok &= BCH.setInvalid(field("name"), !val("name"));
      ok &= BCH.setInvalid(field("whatsapp"), !BCH.validPhone(val("whatsapp")));
      ok &= BCH.setInvalid(field("why"), !val("why"));
      ok &= BCH.setInvalid(field("availability"), !availability.length);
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
          availability,
          availabilityHours,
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

  // ---------- volunteer area: shifts ----------
  function setupShifts(data, ref) {
    $("vol-name").textContent = data.name;
    const note = $("shift-status");
    const said = (d) => {
      if (!(data.availability || []).includes(d)) return "";
      const h = data.availabilityHours?.[d];
      return "You said you could help " + (!h || h.length === BCH.hourSlots.length ? "all night" : BCH.formatHours(h));
    };
    const summary = (n) => (n ? `You're helping on ${n} club night${n === 1 ? "" : "s"}.` : "");
    let saved = { dates: data.shifts || [], hours: data.shiftHours || {} };
    let timer;

    const shifts = datePicker($("shifts"), {
      prefix: "sh",
      label: "I'll help on",
      note: said,
      locked: (d) => BCH.isPast(d),
      onChange() {
        // Save shortly after the last tap, so quick hour taps become one save.
        note.textContent = "Saving…";
        clearTimeout(timer);
        timer = setTimeout(async () => {
          const { dates, hours } = shifts.read();
          try {
            const { fs } = await firebase();
            await fs.updateDoc(ref, { shifts: dates, shiftHours: hours });
            saved = { dates, hours };
            note.textContent = "Saved. " + summary(dates.length);
          } catch (err) {
            console.error(err);
            shifts.set(saved.dates, saved.hours);
            note.textContent = "Couldn't save: " + err.message;
          }
        }, 600);
      },
    });
    shifts.set(saved.dates, saved.hours);
    note.textContent = summary(saved.dates.length);
    show("team", true);
  }

  // ---------- react to sign-in state ----------
  async function start() {
    const { auth, authMod, db, fs } = await firebase();
    authMod.getRedirectResult(auth).catch(() => {});
    authMod.onAuthStateChanged(auth, async (user) => {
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
      setupShifts(data, ref);
    });
  }

  if (page === "apply" || page === "team") {
    start().catch((err) => {
      console.error(err);
      status.textContent = "Couldn't start: " + err.message;
    });
  }
})();
