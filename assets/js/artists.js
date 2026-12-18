(() => {
  const form = document.getElementById("artist-form");
  const avail = document.getElementById("avail");
  const progress = document.getElementById("progress");
  const datesError = document.getElementById("dates-error");
  const errorBox = document.getElementById("form-error");
  const btn = document.getElementById("submit-btn");
  const field = (name) => form.querySelector(`[data-field="${name}"]`);
  const nights = BCH.clubNights;

  const CHOICES = [
    { value: "favourite", label: "★ Favourite" },
    { value: "possible", label: "Possible" },
    { value: "not_possible", label: "Not possible" },
  ];

  // ---------------- Countdown ----------------
  const deadline = new Date(BCH.artistDeadline);
  document.getElementById("deadline-text").textContent =
    "31 December 2026 at midnight (Helsinki time)";
  const pad = (n) => String(n).padStart(2, "0");
  let timer;
  function tick() {
    const ms = deadline - Date.now();
    if (ms <= 0) {
      clearInterval(timer);
      form.hidden = true;
      document.getElementById("countdown").hidden = true;
      document.getElementById("preview-banner").hidden = true;
      if (document.getElementById("success").hidden) document.getElementById("closed").hidden = false;
      return;
    }
    const s = Math.floor(ms / 1000);
    document.getElementById("cd-d").textContent = Math.floor(s / 86400);
    document.getElementById("cd-h").textContent = pad(Math.floor((s % 86400) / 3600));
    document.getElementById("cd-m").textContent = pad(Math.floor((s % 3600) / 60));
    document.getElementById("cd-s").textContent = pad(s % 60);
  }
  tick();
  timer = setInterval(tick, 1000);

  // ---------------- Availability rows ----------------
  nights.forEach((night) => {
    const row = document.createElement("div");
    row.className = "avail-row";
    row.dataset.date = night.date;
    const nameAttr = "av-" + night.date;
    row.innerHTML =
      `<div class="date-label">${BCH.formatDate(night.date, { weekday: "short", day: "numeric", month: "short" })}` +
      `<small>Club night #${night.n}${night.note ? " · " + night.note : ""}</small></div>` +
      `<div class="seg" role="radiogroup" aria-label="Availability on ${BCH.formatDate(night.date, { weekday: "long", day: "numeric", month: "long" })}">` +
      CHOICES.map((c) => {
        const id = `${nameAttr}-${c.value}`;
        return `<input type="radio" id="${id}" name="${nameAttr}" value="${c.value}"><label for="${id}">${c.label}</label>`;
      }).join("") +
      `</div>`;
    avail.append(row);
  });

  const answers = () =>
    nights.map((n) => ({
      date: n.date,
      choice: form.querySelector(`input[name="av-${n.date}"]:checked`)?.value || null,
    }));

  function updateProgress() {
    const a = answers();
    const done = a.filter((x) => x.choice).length;
    const fav = a.some((x) => x.choice === "favourite");
    progress.innerHTML =
      `<strong>${done} / ${a.length}</strong> dates answered · ` +
      (fav ? "★ favourite chosen" : "no favourite chosen yet");
  }

  avail.addEventListener("change", (e) => {
    const input = e.target;
    // Only one favourite: picking a new one clears the old one,
    // so that date needs a new answer.
    if (input.value === "favourite") {
      avail.querySelectorAll('input[value="favourite"]:checked').forEach((other) => {
        if (other !== input) {
          other.checked = false;
          if (field("dates").classList.contains("invalid")) other.closest(".avail-row").classList.add("missing");
        }
      });
    }
    input.closest(".avail-row").classList.remove("missing");
    updateProgress();
    if (field("dates").classList.contains("invalid")) validateDates();
  });
  updateProgress();

  form.addEventListener("input", (e) => {
    const wrap = e.target.closest("[data-field]");
    if (wrap && wrap.dataset.field !== "dates") wrap.classList.remove("invalid");
    errorBox.textContent = "";
  });

  // ---------------- Validation ----------------
  const val = (name) => (form.elements[name].value || "").trim();

  function validateDates() {
    const a = answers();
    const missing = a.filter((x) => !x.choice);
    const favs = a.filter((x) => x.choice === "favourite").length;
    avail.querySelectorAll(".avail-row").forEach((row) => {
      row.classList.toggle("missing", !a.find((x) => x.date === row.dataset.date).choice);
    });
    let msg = "";
    if (missing.length) msg = `Please answer all dates. ${missing.length} still empty.`;
    else if (favs !== 1) msg = "Please choose one ★ Favourite date.";
    datesError.textContent = msg;
    return BCH.setInvalid(field("dates"), Boolean(msg));
  }

  function validate() {
    let ok = true;
    ok &= BCH.setInvalid(field("name"), !val("name"));
    ok &= BCH.setInvalid(field("nickname"), !val("nickname"));
    ok &= BCH.setInvalid(field("whatsapp"), !BCH.validPhone(val("whatsapp")));
    ok &= validateDates();
    ok &= BCH.setInvalid(field("consent"), !form.consent.checked);
    return Boolean(ok);
  }

  // ---------------- Submit ----------------
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.textContent = "";
    if (Date.now() >= deadline) return tick();
    if (!validate()) {
      errorBox.textContent = "Please fill in the highlighted parts.";
      form.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const a = answers();
    const data = {
      name: val("name"),
      nickname: val("nickname"),
      whatsapp: val("whatsapp"),
      description: val("description"),
      favourite: a.find((x) => x.choice === "favourite").date,
      possible: a.filter((x) => x.choice === "possible").map((x) => x.date),
      notPossible: a.filter((x) => x.choice === "not_possible").map((x) => x.date),
    };

    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const res = await BCH.submit("artist", data);
      document.getElementById("success-text").textContent =
        `Your favourite date is ${BCH.formatDate(data.favourite, { weekday: "long", day: "numeric", month: "long" })}. ` +
        `We'll get back to you on WhatsApp after the deadline.` +
        (res && res.preview ? " (Preview: nothing was actually sent.)" : "");
      form.hidden = true;
      document.getElementById("success").hidden = false;
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (err) {
      errorBox.textContent = err.message;
      btn.disabled = false;
      btn.textContent = "Send application";
    }
  });
})();
