(() => {
  const cfg = window.PAWSE_BOOKING;
  const $ = (id) => document.getElementById(id);
  const emailOk = (v) => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v);
  const phoneOk = (v) => /^[6-9]\d{9}$/.test(v);
  const state = { mode: "both", method: "email", direct: "email", contact: "", timer: null, seconds: 0, length: 6 };

  function api(path, body) {
    return fetch(`${cfg.API_BASE}${path}`, {
      method: body ? "POST" : "GET",
      headers: body ? { "Content-Type": "application/json" } : undefined,
      body: body ? JSON.stringify(body) : undefined,
    }).then(async (res) => {
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.error || "Request failed");
      return data;
    });
  }

  function setTab(group, value, attr) {
    document.querySelectorAll(`[${attr}]`).forEach((btn) => {
      const on = btn.getAttribute(attr) === value;
      btn.classList.toggle("method-on", on);
      btn.classList.toggle("border", !on);
    });
    if (group === "otp") {
      state.method = value;
      $("email-wrap").classList.toggle("hidden", value !== "email");
      $("phone-wrap").classList.toggle("hidden", value !== "phone");
    } else {
      state.direct = value;
      $("direct-email-wrap").classList.toggle("hidden", value !== "email");
      $("direct-phone-wrap").classList.toggle("hidden", value !== "phone");
    }
  }

  function contactValue(direct) {
    if (direct) return state.direct === "email" ? $("direct-email").value.trim().toLowerCase() : $("direct-phone").value.trim();
    return state.method === "email" ? $("email-search").value.trim().toLowerCase() : $("phone-search").value.trim();
  }

  function validate(direct) {
    const channel = direct ? state.direct : state.method;
    const value = contactValue(direct);
    const err = $(direct ? "direct-err" : "search-err");
    if (channel === "email" && !emailOk(value)) { err.textContent = "Enter the email you used when booking"; return null; }
    if (channel === "phone" && !phoneOk(value)) { err.textContent = "Enter a valid 10-digit mobile number"; return null; }
    err.textContent = "";
    return value;
  }

  function renderTickets(data) {
    const host = $("results");
    const tickets = data.tickets || [];
    if (!tickets.length) {
      host.innerHTML = `<p class="rounded-2xl bg-white p-4 text-center">No tickets found for this contact.</p>`;
      return;
    }
    host.innerHTML = `<p class="font-extrabold">${tickets.length} ticket${tickets.length > 1 ? "s" : ""} found</p>`
      + tickets.map((t) => `<a class="block rounded-2xl bg-white p-4 shadow-sm" href="ticket.html?id=${encodeURIComponent(t.ticketId)}">
        <span class="block font-extrabold">${t.name || "Pawse ticket"}</span>
        <span class="block text-sm text-gray-500">${t.ticketId}</span>
        <span class="mt-2 inline-flex font-extrabold text-paw-purple">View ticket →</span>
      </a>`).join("");
  }

  function showOtp() {
    $("step-contact").classList.add("hidden");
    $("step-otp").classList.remove("hidden");
    $("otp-to").textContent = state.method === "email" ? state.contact : `+91 ${state.contact}`;
    document.querySelector(".otp-digit")?.focus();
  }

  function startTimer(seconds) {
    clearInterval(state.timer);
    state.seconds = seconds || 60;
    const btn = $("resend-otp");
    btn.disabled = true;
    btn.textContent = `Resend code (${state.seconds}s)`;
    state.timer = setInterval(() => {
      state.seconds -= 1;
      if (state.seconds <= 0) {
        clearInterval(state.timer);
        btn.disabled = false;
        btn.textContent = "Resend code";
        return;
      }
      btn.textContent = `Resend code (${state.seconds}s)`;
    }, 1000);
  }

  function otpCode() {
    return Array.from(document.querySelectorAll(".otp-digit")).map((el) => el.value).join("");
  }

  document.querySelectorAll("[data-method]").forEach((btn) => btn.addEventListener("click", () => setTab("otp", btn.dataset.method, "data-method")));
  document.querySelectorAll("[data-direct]").forEach((btn) => btn.addEventListener("click", () => setTab("direct", btn.dataset.direct, "data-direct")));

  document.querySelectorAll(".otp-digit").forEach((input, idx, all) => {
    input.addEventListener("input", () => {
      input.value = input.value.replace(/\D/g, "").slice(0, 1);
      if (input.value && all[idx + 1]) all[idx + 1].focus();
    });
    input.addEventListener("keydown", (e) => {
      if (e.key === "Backspace" && !input.value && all[idx - 1]) all[idx - 1].focus();
    });
  });

  $("send-otp").addEventListener("click", async () => {
    const contact = validate(false);
    if (!contact) return;
    state.contact = contact;
    $("send-otp").disabled = true;
    $("send-otp").textContent = "Sending…";
    try {
      const data = await api("/api/my-tickets/otp/send", { channel: state.method, contact, eventId: cfg.EVENT_ID });
      showOtp();
      startTimer(data.resendCooldownSeconds);
    } catch (err) {
      $("search-err").textContent = err.message;
    } finally {
      $("send-otp").disabled = false;
      $("send-otp").textContent = "Send OTP";
    }
  });

  $("resend-otp").addEventListener("click", async () => {
    try {
      const data = await api("/api/my-tickets/otp/send", { channel: state.method, contact: state.contact, eventId: cfg.EVENT_ID });
      startTimer(data.resendCooldownSeconds);
    } catch (err) {
      $("otp-err").textContent = err.message;
    }
  });

  $("change-contact").addEventListener("click", () => {
    $("step-otp").classList.add("hidden");
    $("step-contact").classList.remove("hidden");
    $("results").innerHTML = "";
  });

  $("verify-otp").addEventListener("click", async () => {
    const code = otpCode();
    if (code.length !== state.length) { $("otp-err").textContent = "Enter the full code"; return; }
    $("otp-err").textContent = "";
    $("verify-otp").disabled = true;
    try {
      const data = await api("/api/my-tickets/otp/verify", { channel: state.method, contact: state.contact, code, eventId: cfg.EVENT_ID });
      renderTickets(data);
    } catch (err) {
      $("otp-err").textContent = err.message;
    } finally {
      $("verify-otp").disabled = false;
    }
  });

  $("find-btn").addEventListener("click", async () => {
    const contact = validate(true);
    if (!contact) return;
    $("find-btn").disabled = true;
    try {
      const data = await api("/api/my-tickets/lookup", { channel: state.direct, contact, eventId: cfg.EVENT_ID });
      renderTickets(data);
    } catch (err) {
      $("direct-err").textContent = err.message;
    } finally {
      $("find-btn").disabled = false;
    }
  });

  $("open-book").addEventListener("click", () => { window.location.href = "index.html#book"; });

  api("/api/my-tickets/config").then((cfgData) => {
    state.mode = cfgData.mode || "both";
    state.length = cfgData.otpLength || 6;
    if (cfgData.directLookupEnabled) {
      $("step-direct").classList.remove("hidden");
      $("page-hint").textContent = "Enter the email or mobile you used when booking. No code is needed right now.";
      if (cfgData.mode === "email") setTab("direct", "email", "data-direct");
      return;
    }
    $("step-contact").classList.remove("hidden");
    if (cfgData.mode === "email") {
      $("otp-tabs").classList.add("hidden");
      setTab("otp", "email", "data-method");
      $("page-hint").textContent = "We'll send a one-time code to the email you used when booking.";
    } else if (cfgData.mode === "phone") {
      $("otp-tabs").classList.add("hidden");
      setTab("otp", "phone", "data-method");
      $("page-hint").textContent = "We'll send a one-time code to the mobile you used when booking.";
    } else {
      $("page-hint").textContent = "Enter the email or mobile from your booking. We'll send a one-time code, then show your tickets.";
    }
  }).catch(() => {
    $("page-hint").textContent = "Could not load ticket lookup settings. Try again in a moment.";
  });
})();
