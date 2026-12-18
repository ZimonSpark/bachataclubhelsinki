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

  // ---------------- Availability calendar ----------------
  // One month grid per month of the season. Party nights are tappable;
  // Fridays without a party are greyed out. Tapping a night opens the
  // Favourite / Possible / Not possible picker underneath.
  const choices = {}; // date -> "favourite" | "possible" | "not_possible"
  const nightByDate = Object.fromEntries(nights.map((n) => [n.date, n]));
  const iso = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  const LABEL = Object.fromEntries(CHOICES.map((c) => [c.value, c.label]));
  let current = null;

  const months = [...new Set(nights.map((n) => n.date.slice(0, 7)))];
  const cal = document.createElement("div");
  cal.className = "cal";
  months.forEach((ym) => {
    const [y, m] = ym.split("-").map(Number);
    const first = new Date(y, m - 1, 1);
    const box = document.createElement("div");
    box.className = "cal-month";
    box.innerHTML =
      `<div class="cal-title">${first.toLocaleDateString("en-GB", { month: "long", year: "numeric" })}</div>` +
      `<div class="cal-grid">${["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"]
        .map((d) => `<span class="cal-dow${d === "Fri" ? " fri" : ""}">${d}</span>`).join("")}</div>`;
    const grid = box.querySelector(".cal-grid");
    for (let i = 0; i < (first.getDay() + 6) % 7; i++) grid.append(document.createElement("span"));
    for (let d = new Date(first); d.getMonth() === m - 1; d.setDate(d.getDate() + 1)) {
      const date = iso(d);
      const night = nightByDate[date];
      if (night) {
        const b = document.createElement("button");
        b.type = "button";
        b.className = "cal-day party";
        b.dataset.date = date;
        b.innerHTML = `<span class="num">${d.getDate()}</span><span class="mark"></span>`;
        b.setAttribute("aria-label", `${BCH.formatDate(date, { weekday: "long", day: "numeric", month: "long" })}, club night ${night.n}`);
        grid.append(b);
      } else {
        const s = document.createElement("span");
        const isFri = d.getDay() === 5;
        s.className = "cal-day" + (isFri ? " no-party" : "");
        s.innerHTML = `<span class="num">${d.getDate()}</span>`;
        if (isFri) s.title = "No club night";
        grid.append(s);
      }
    }
    cal.append(box);
  });

  const picker = document.createElement("div");
  picker.className = "cal-picker";
  picker.innerHTML =
    `<div class="date-label" id="pick-label"></div>` +
    `<div class="seg" role="radiogroup" aria-labelledby="pick-label">` +
    CHOICES.map((c) => `<input type="radio" id="pick-${c.value}" name="pick" value="${c.value}"><label for="pick-${c.value}">${c.label}</label>`).join("") +
    `</div>`;

  const legend = document.createElement("div");
  legend.className = "cal-legend";
  legend.innerHTML =
    `<span><i class="sw favourite"></i>Favourite</span><span><i class="sw possible"></i>Possible</span>` +
    `<span><i class="sw not_possible"></i>Not possible</span><span><i class="sw open"></i>Not answered</span>` +
    `<span><i class="sw no-party"></i>No club night</span>`;

  avail.append(cal, picker, legend);

  function paint() {
    cal.querySelectorAll(".cal-day.party").forEach((b) => {
      const c = choices[b.dataset.date];
      b.classList.remove("favourite", "possible", "not_possible");
      if (c) b.classList.add(c);
      b.classList.toggle("selected", b.dataset.date === current);
      b.querySelector(".mark").textContent = c ? LABEL[c].replace("★ ", "") : "";
    });
  }

  function select(date) {
    current = date;
    const n = nightByDate[date];
    picker.querySelector("#pick-label").innerHTML =
      `${BCH.formatDate(date, { weekday: "long", day: "numeric", month: "long" })}` +
      `<small>Club night #${n.n}${n.note ? " · " + n.note : ""}</small>`;
    picker.querySelectorAll("input").forEach((i) => (i.checked = choices[date] === i.value));
    paint();
  }

  cal.addEventListener("click", (e) => {
    const b = e.target.closest(".cal-day.party");
    if (b) select(b.dataset.date);
  });

  picker.addEventListener("change", (e) => {
    const value = e.target.value;
    // Only one favourite: picking a new one clears the old one.
    if (value === "favourite") Object.keys(choices).forEach((d) => { if (choices[d] === "favourite") delete choices[d]; });
    choices[current] = value;
    updateProgress();
    if (field("dates").classList.contains("invalid")) validateDates();
    // Move on to the next unanswered night, if any.
    const next = nights.find((n) => !choices[n.date] && n.date > current) || nights.find((n) => !choices[n.date]);
    setTimeout(() => select(next ? next.date : current), next ? 250 : 0);
  });

  const answers = () => nights.map((n) => ({ date: n.date, choice: choices[n.date] || null }));

  function updateProgress() {
    const a = answers();
    const done = a.filter((x) => x.choice).length;
    const fav = a.some((x) => x.choice === "favourite");
    progress.innerHTML =
      `<strong>${done} / ${a.length}</strong> dates answered · ` +
      (fav ? "favourite chosen" : "no favourite chosen yet");
  }
  select(nights[0].date);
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
    cal.querySelectorAll(".cal-day.party").forEach((b) => {
      b.classList.toggle("missing", !choices[b.dataset.date]);
    });
    let msg = "";
    if (missing.length) msg = `Please answer all dates. ${missing.length} still empty.`;
    else if (favs !== 1) msg = "Please choose one Favourite date.";
    datesError.textContent = msg;
    return BCH.setInvalid(field("dates"), Boolean(msg));
  }

  function validate() {
    let ok = true;
    ok &= BCH.setInvalid(field("name"), !val("name"));
    ok &= BCH.setInvalid(field("social"), !val("social"));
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
      social: val("social"),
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
