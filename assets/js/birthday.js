(() => {
  const form = document.getElementById("birthday-form");
  const grid = document.getElementById("date-grid");
  const bdayPerson = document.getElementById("bday-person");
  const applicantLegend = document.getElementById("applicant-legend");
  const errorBox = document.getElementById("form-error");
  const btn = document.getElementById("submit-btn");
  const field = (name) => form.querySelector(`[data-field="${name}"]`);

  // ---- Build the date picker from the season calendar ----
  BCH.clubNights.forEach((night) => {
    const id = "d-" + night.date;
    const past = BCH.isPast(night.date);
    const input = Object.assign(document.createElement("input"), {
      type: "radio", name: "date", id, value: night.date, disabled: past,
    });
    const label = document.createElement("label");
    label.htmlFor = id;
    label.innerHTML =
      `<span class="dow">${BCH.formatDate(night.date, { weekday: "short" })}${night.n ? " · #" + night.n : ""}</span>` +
      `<span class="day">${BCH.formatDate(night.date, { day: "numeric", month: "short" })}</span>` +
      (night.note ? `<span class="note">${night.note}</span>` : "");
    grid.append(input, label);
  });

  // ---- "For me" / "For someone else" ----
  const forSomeoneElse = () => form.for.value === "someone_else";
  const syncFor = () => {
    bdayPerson.hidden = !forSomeoneElse();
    applicantLegend.textContent = forSomeoneElse() ? "Your details (person applying)" : "Your details";
  };
  form.querySelectorAll('input[name="for"]').forEach((r) => r.addEventListener("change", syncFor));
  syncFor();

  // Clear an error as soon as the user fixes it.
  form.addEventListener("input", (e) => {
    const wrap = e.target.closest("[data-field]");
    if (wrap) wrap.classList.remove("invalid");
    errorBox.textContent = "";
  });

  // ---- Validation ----
  const val = (name) => (form.elements[name].value || "").trim();
  function validate() {
    let ok = true;
    ok &= BCH.setInvalid(field("applicantName"), !val("applicantName"));
    ok &= BCH.setInvalid(field("applicantWhatsapp"), !BCH.validPhone(val("applicantWhatsapp")));
    if (forSomeoneElse()) {
      ok &= BCH.setInvalid(field("birthdayName"), !val("birthdayName"));
      ok &= BCH.setInvalid(field("birthdayWhatsapp"), !BCH.validPhone(val("birthdayWhatsapp")));
    }
    ok &= BCH.setInvalid(field("date"), !form.querySelector('input[name="date"]:checked'));
    ok &= BCH.setInvalid(field("song"), !val("song"));
    ok &= BCH.setInvalid(field("consent"), !form.consent.checked);
    return Boolean(ok);
  }

  // ---- Submit ----
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    errorBox.textContent = "";
    if (!validate()) {
      errorBox.textContent = "Please fill in the highlighted fields.";
      form.querySelector(".invalid")?.scrollIntoView({ behavior: "smooth", block: "center" });
      return;
    }

    const other = forSomeoneElse();
    const birthdayWhatsapp = other ? val("birthdayWhatsapp") : val("applicantWhatsapp");
    const data = {
      forSomeoneElse: other,
      applicantName: val("applicantName"),
      applicantWhatsapp: val("applicantWhatsapp"),
      birthdayName: other ? val("birthdayName") : val("applicantName"),
      birthdayWhatsapp,
      birthdayWhatsappDigits: BCH.phoneDigits(birthdayWhatsapp),
      date: form.querySelector('input[name="date"]:checked').value,
      song: val("song"),
    };

    btn.disabled = true;
    btn.textContent = "Sending…";
    try {
      const res = await BCH.submit("birthday", data);
      const who = data.forSomeoneElse ? `${data.birthdayName}'s` : "your";
      document.getElementById("success-text").textContent =
        `We've got ${who} birthday dance request for ${BCH.formatDate(data.date, { weekday: "long", day: "numeric", month: "long" })}. ` +
        `You'll receive confirmation on WhatsApp.` + (res && res.preview ? " (Preview: nothing was actually sent.)" : "");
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
