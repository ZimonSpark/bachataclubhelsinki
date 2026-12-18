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
    const grid = $("date-grid");
    const errorBox = $("form-error");
    const btn = $("submit-btn");
    const field = (n) => form.querySelector(`[data-field="${n}"]`);
    const val = (n) => (form.elements[n].value || "").trim();

    if (!grid.childElementCount) {
      BCH.clubNights.forEach((n) => {
        const id = "av-" + n.date;
        const input = document.createElement("input");
        input.type = "checkbox";
        input.id = id;
        input.value = n.date;
        const label = document.createElement("label");
        label.htmlFor = id;
        label.innerHTML =
          `<span class="dow">${BCH.formatDate(n.date, { weekday: "short" })}</span>` +
          `<span class="day">${BCH.formatDate(n.date, { day: "numeric", month: "short" })}</span>` +
          (n.note ? `<span class="note">${n.note}</span>` : "");
        grid.append(input, label);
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
      const availability = [...grid.querySelectorAll("input:checked")].map((i) => i.value);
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
      const usual = (data.availability || []).includes(n.date);
      row.innerHTML =
        `<span class="shift-date"><strong>${nightLabel(n)}</strong>` +
        `<small>Club night #${n.n}${n.note ? " · " + n.note : ""}${usual ? " · you said you could usually help" : ""}</small></span>` +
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
