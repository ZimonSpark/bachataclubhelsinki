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
    const grid = $("date-list");
    const errorBox = $("form-error");
    const btn = $("submit-btn");
    const field = (n) => form.querySelector(`[data-field="${n}"]`);
    const val = (n) => (form.elements[n].value || "").trim();

    if (!grid.childElementCount) {
      // One row per club night: a switch for the date, and when it's on, the
      // hourly slots 17:00–02:00, all ticked by default.
      // Every Friday of the season grouped by month, like a calendar. Club nights
      // get a switch and, when on, the hourly slots 17:00–02:00 (all ticked);
      // Fridays without a club night are greyed out.
      const nights = BCH.clubNights;
      const byDate = Object.fromEntries(nights.map((n) => [n.date, n]));
      const pad = (x) => String(x).padStart(2, "0");
      const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
      const first = BCH.parseDate(nights[0].date);
      const last = BCH.parseDate(nights[nights.length - 1].date);
      const start = new Date(first.getFullYear(), first.getMonth(), 1);
      const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
      while (start.getDay() !== 5) start.setDate(start.getDate() + 1);

      let month;
      for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
        if (!month || d.getDate() <= 7) {
          month = document.createElement("div");
          month.className = "cal-month";
          month.innerHTML = `<div class="cal-title">${d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>`;
          grid.append(month);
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
        const row = document.createElement("div");
        row.className = "vol-date";
        row.dataset.date = n.date;
        row.innerHTML =
          `<label class="vol-date-head">` + dayBox +
          `<span class="fri-info">Club night #${n.n}${n.note ? `<small>${n.note}</small>` : ""}</span>` +
          `<span class="vol-date-hours" aria-live="polite"></span>` +
          `<input type="checkbox" class="day-toggle" value="${n.date}" aria-label="I could help on ${nightLabel(n)}">` +
          `<span class="knob" aria-hidden="true"></span></label>` +
          `<div class="slots" role="group" aria-label="Hours on ${nightLabel(n)}" hidden>` +
          BCH.hourSlots.map((h) => {
            const id = `slot-${n.date}-${h.slice(0, 2)}`;
            return `<input type="checkbox" id="${id}" value="${h}"><label for="${id}">${h}–${BCH.slotEnd(h)}</label>`;
          }).join("") +
          `</div>`;
        month.append(row);
      }
      const summarise = (row) => {
        const on = [...row.querySelectorAll(".slots input:checked")].map((i) => i.value);
        row.querySelector(".vol-date-hours").textContent =
          !row.querySelector(".day-toggle").checked ? "" : !on.length || on.length === BCH.hourSlots.length ? "all night" : BCH.formatHours(on);
      };
      grid.addEventListener("change", (e) => {
        const row = e.target.closest(".vol-date");
        const slots = row.querySelectorAll(".slots input");
        if (e.target.classList.contains("day-toggle")) {
          // Turning a date on shows the hours with none selected (= the whole night);
          // tapping an hour selects it. Turning the date off clears them.
          slots.forEach((s) => (s.checked = false));
          row.querySelector(".slots").hidden = !e.target.checked;
        }
        row.classList.toggle("on", row.querySelector(".day-toggle").checked);
        summarise(row);
      });
      form.addEventListener("input", (e) => {
        e.target.closest("[data-field]")?.classList.remove("invalid");
        errorBox.textContent = "";
      });
    }
    if (!form.elements.name.value && user.displayName) form.elements.name.value = user.displayName;

    form.onsubmit = async (e) => {
      e.preventDefault();
      errorBox.textContent = "";
      const availability = [...grid.querySelectorAll(".day-toggle:checked")].map((i) => i.value);
      const availabilityHours = Object.fromEntries(
        availability.map((d) => [
          d,
          (() => {
            const picked = [...grid.querySelectorAll(`.vol-date[data-date="${d}"] .slots input:checked`)].map((i) => i.value);
            return picked.length ? picked : [...BCH.hourSlots]; // no hours picked = the whole night
          })(),
        ])
      );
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
    const box = $("shifts");
    const note = $("shift-status");
    let shifts = new Set(data.shifts || []);
    box.replaceChildren();

    BCH.clubNights.forEach((n) => {
      const row = document.createElement("label");
      row.className = "shift-row";
      const usualHours = data.availabilityHours?.[n.date];
      const usual = (data.availability || []).includes(n.date);
      row.innerHTML =
        `<span class="shift-date"><strong>${nightLabel(n)}</strong>` +
        `<small>Club night #${n.n}${n.note ? " · " + n.note : ""}${usual ? ` · you said you could help${usualHours ? " " + (usualHours.length === BCH.hourSlots.length ? "all night" : BCH.formatHours(usualHours)) : ""}` : ""}</small></span>` +
        `<input type="checkbox" value="${n.date}"${shifts.has(n.date) ? " checked" : ""}${BCH.isPast(n.date) ? " disabled" : ""}>` +
        `<span class="knob" aria-hidden="true"></span>`;
      box.append(row);
    });

    box.onchange = async (e) => {
      const input = e.target;
      const before = new Set(shifts);
      input.checked ? shifts.add(input.value) : shifts.delete(input.value);
      note.textContent = "Saving…";
      try {
        const { fs } = await firebase();
        await fs.updateDoc(ref, { shifts: [...shifts].sort() });
        note.textContent = `Saved. You're helping on ${shifts.size} club night${shifts.size === 1 ? "" : "s"}.`;
      } catch (err) {
        console.error(err);
        shifts = before;
        input.checked = !input.checked;
        note.textContent = "Couldn't save: " + err.message;
      }
    };
    note.textContent = shifts.size ? `You're helping on ${shifts.size} club night${shifts.size === 1 ? "" : "s"}.` : "";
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
