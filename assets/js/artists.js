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
    { value: "possible", label: "Yes" },
    { value: "not_possible", label: "No" },
  ];

  // ---------------- Countdown ----------------
  const deadline = new Date(BCH.artistDeadline);
  document.getElementById("deadline-text").textContent =
    "14 January 2027 at midnight (Helsinki time)";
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

  // ---------------- Availability: Fridays by month ----------------
  // Every Friday of the season, grouped under its month. Club nights get the
  // Favourite / Possible / Not possible choice; Fridays without a party are greyed out.
  const taken = new Set(); // dates whose workshop already has an artist: no answer needed
  const choices = {}; // date -> "favourite" | "possible" | "not_possible"
  const nightByDate = Object.fromEntries(nights.map((n) => [n.date, n]));
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

  const first = BCH.parseDate(nights[0].date);
  const last = BCH.parseDate(nights[nights.length - 1].date);
  const start = new Date(first.getFullYear(), first.getMonth(), 1);
  const end = new Date(last.getFullYear(), last.getMonth() + 1, 0);
  while (start.getDay() !== 5) start.setDate(start.getDate() + 1);

  let monthBox;
  for (const d = new Date(start); d <= end; d.setDate(d.getDate() + 7)) {
    if (!monthBox || d.getDate() <= 7) {
      monthBox = document.createElement("div");
      monthBox.className = "cal-month";
      monthBox.innerHTML = `<div class="cal-title">${d.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>`;
      avail.append(monthBox);
    }
    const date = iso(d);
    const night = nightByDate[date];
    const row = document.createElement("div");
    row.dataset.date = date;
    const dayLabel = `<div class="fri-date"><span class="dnum">${d.getDate()}</span><span class="dname">Fri</span></div>`;
    if (night) {
      row.className = "fri-row party";
      row.innerHTML =
        dayLabel +
        `<div class="fri-info">Club night #${night.n}${night.note ? `<small>${night.note}</small>` : ""}</div>` +
        `<div class="seg" role="radiogroup" aria-label="Availability on ${BCH.formatDate(date, { weekday: "long", day: "numeric", month: "long" })}">` +
        CHOICES.map((c) => {
          const id = `av-${date}-${c.value}`;
          return `<input type="radio" id="${id}" name="av-${date}" value="${c.value}"><label for="${id}">${c.label}</label>`;
        }).join("") +
        `</div>`;
    } else {
      row.className = "fri-row no-party";
      row.innerHTML = dayLabel + `<div class="fri-info">No club night</div>`;
    }
    monthBox.append(row);
  }

  avail.addEventListener("change", (e) => {
    const input = e.target;
    const date = input.closest(".fri-row").dataset.date;
    // Only one favourite: picking a new one clears the old one, so that date needs a new answer.
    if (input.value === "favourite") {
      Object.keys(choices).forEach((d) => {
        if (d !== date && choices[d] === "favourite") {
          delete choices[d];
          avail.querySelector(`input[name="av-${d}"][value="favourite"]`).checked = false;
        }
      });
    }
    choices[date] = input.value;
    avail.querySelectorAll(".fri-row.party").forEach((r) => {
      r.classList.remove("favourite", "possible", "not_possible");
      if (choices[r.dataset.date]) r.classList.add(choices[r.dataset.date]);
    });
    input.closest(".fri-row").classList.remove("missing");
    updateProgress();
    if (field("dates").classList.contains("invalid")) validateDates();
  });

  // Nights already given to an artist: "Workshop assigned" replaces the choices.
  function markTaken(dates) {
    dates.forEach((date) => {
      const row = avail.querySelector(`.fri-row.party[data-date="${date}"]`);
      if (!row || taken.has(date)) return;
      taken.add(date);
      delete choices[date];
      row.className = "fri-row party taken";
      const tag = document.createElement("span");
      tag.className = "taken-tag";
      tag.textContent = "Workshop assigned";
      row.querySelector(".seg").replaceWith(tag);
    });
    updateProgress();
    if (field("dates").classList.contains("invalid")) validateDates();
  }

  const answers = () => nights.filter((n) => !taken.has(n.date)).map((n) => ({ date: n.date, choice: choices[n.date] || null }));

  function updateProgress() {
    const a = answers();
    if (!a.length) {
      progress.textContent = "All workshops are assigned.";
      return;
    }
    const done = a.filter((x) => x.choice).length;
    const fav = a.some((x) => x.choice === "favourite");
    progress.innerHTML =
      `<strong>${done} / ${a.length}</strong> club nights answered · ` +
      (fav ? "favourite chosen" : "no favourite chosen yet");
  }
  updateProgress();
  // If this can't load, every night simply stays open for answers.
  BCH.takenWorkshops().then(markTaken).catch((err) => console.error("taken workshops", err));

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
    avail.querySelectorAll(".fri-row.party:not(.taken)").forEach((r) => {
      r.classList.toggle("missing", !choices[r.dataset.date]);
    });
    let msg = "";
    if (!a.length) msg = "All workshops are assigned.";
    else if (missing.length) msg = `Please answer all club nights. ${missing.length} still empty.`;
    else if (favs !== 1) msg = "Please choose one Favourite date.";
    datesError.textContent = msg;
    return BCH.setInvalid(field("dates"), Boolean(msg));
  }

  function validate() {
    let ok = true;
    ok &= BCH.setInvalid(field("name"), !val("name"));
    ok &= BCH.setInvalid(field("social"), !val("social"));
    ok &= BCH.setInvalid(field("whatsapp"), !BCH.validPhone(val("whatsapp")));
    ok &= BCH.setInvalid(field("fee"), !form.fee.value);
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
      social: val("social"),
      whatsapp: val("whatsapp"),
      description: val("description"),
      fee: Number(form.fee.value),
      pair: form.pair.value === "pair",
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
