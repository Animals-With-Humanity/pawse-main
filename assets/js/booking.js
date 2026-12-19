(() => {
  const cfg = window.PAWSE_BOOKING;
  if (!cfg) return;
  const $ = (id) => document.getElementById(id);
  const dlg = $("booking");
  if (!dlg) return;

  const DAY_FILTERS = [
    { key: "day1", label: "Day 1" },
    { key: "day2", label: "Day 2" },
    { key: "day3", label: "Day 3" },
    { key: "festival", label: "Full festival" },
  ];
  const MAX_LINES = 5;
  const MAX_TICKETS = 10;

  const state = {
    step: 1,
    types: [],
    lines: [],
    loaded: false,
    loading: false,
    closed: false,
    event: {
      name: cfg.EVENT_NAME,
      date: cfg.EVENT_DATE,
      venue: cfg.EVENT_VENUE,
      platformFeeType: "flat",
      platformFee: 0,
      platformFeeGstPercent: 0,
    },
    coupon: null,
    pricing: { original: 0, discount: 0, final: 0, fee: 0, gst: 0, roundOff: 0, total: 0, bogo: false },
    guest: null,
    ticketIds: [],
  };

  function money(n) {
    const v = Number(n) || 0;
    const abs = Math.abs(v);
    const body = abs % 1 === 0 ? `₹${abs}` : `₹${abs.toFixed(2)}`;
    return v < 0 ? `−${body}` : body;
  }

  function newLine() {
    return { id: `l${Date.now()}${Math.random().toString(36).slice(2, 6)}`, ticketTypeId: null, quantity: 1, dayFilter: "day1" };
  }

  function matchesDay(type, filter) {
    const keys = type.validDayKeys || [];
    if (filter === "festival") return keys.includes("all");
    return keys.includes(filter) || keys.includes("all");
  }

  function firstAvailable(filter, lineId) {
    return state.types.find((type) => {
      if (type.soldOut || !matchesDay(type, filter)) return false;
      return !state.lines.some((line) => line.id !== lineId && line.ticketTypeId === type.id);
    }) || null;
  }

  function ensureSelection(line) {
    const current = state.types.find((type) => type.id === line.ticketTypeId && matchesDay(type, line.dayFilter) && !type.soldOut);
    if (current) return;
    const next = firstAvailable(line.dayFilter, line.id);
    line.ticketTypeId = next ? next.id : null;
  }

  function cart() {
    let totalQty = 0;
    let original = 0;
    const labels = [];
    const lineItems = [];
    const rows = [];
    for (const line of state.lines) {
      const type = state.types.find((t) => t.id === line.ticketTypeId);
      if (!type) continue;
      totalQty += line.quantity;
      const lineTotal = type.price * line.quantity;
      original += lineTotal;
      labels.push(`${line.quantity} × ${type.label}`);
      lineItems.push({ ticketTypeId: type.id, quantity: line.quantity });
      rows.push({ label: type.label, qty: line.quantity, price: type.price, total: lineTotal });
    }
    return {
      totalQty,
      original,
      labels,
      lineItems,
      rows,
      complete: lineItems.length === state.lines.length && totalQty > 0,
    };
  }

  function feeFor(amount) {
    if (amount <= 0) return { fee: 0, gst: 0, roundOff: 0, total: 0 };
    const feeType = state.event.platformFeeType === "percent" ? "percent" : "flat";
    const feeValue = state.event.platformFee || 0;
    const fee = feeType === "percent" ? Number(((amount * feeValue) / 100).toFixed(2)) : feeValue;
    const gst = Number(((fee * (state.event.platformFeeGstPercent || 0)) / 100).toFixed(2));
    const exact = amount + fee + gst;
    const rounded = Math.round(exact);
    return { fee: Number(fee.toFixed(2)), gst, roundOff: Number((rounded - exact).toFixed(2)), total: rounded };
  }

  function refreshPrice() {
    const c = cart();
    if (!state.coupon) {
      state.pricing.original = c.original;
      state.pricing.discount = 0;
      state.pricing.final = c.original;
      state.pricing.bogo = false;
    }
    const fees = feeFor(state.pricing.final);
    state.pricing.fee = fees.fee;
    state.pricing.gst = fees.gst;
    state.pricing.roundOff = fees.roundOff;
    state.pricing.total = state.pricing.final === 0 ? 0 : fees.total;
    $("bk-foot-qty").textContent = `Total · ${c.totalQty} ticket${c.totalQty === 1 ? "" : "s"}`;
    $("bk-foot-total").textContent = c.complete ? (state.pricing.final === 0 ? "FREE" : money(state.pricing.total)) : money(c.original);
    paintSummary(c);
    paintNext(c);
  }

  function paintSummary(c) {
    const box = $("bk-summary");
    if (!box || state.step !== 3) return;
    const feeLabel = state.event.platformFeeType === "percent"
      ? `Platform fee (${state.event.platformFee}%)`
      : "Platform fee";
    const rows = [
      [`Passes (${c.totalQty})`, money(state.pricing.original)],
    ];
    if (state.pricing.discount > 0) rows.push([`Coupon (${state.coupon.code})`, `−${money(state.pricing.discount)}`]);
    if (state.pricing.bogo) rows.push(["BOGO", "extra ticket"]);
    rows.push([feeLabel, money(state.pricing.fee)]);
    rows.push([`GST (${state.event.platformFeeGstPercent || 0}%)`, money(state.pricing.gst)]);
    if (state.pricing.roundOff) rows.push(["Round off", money(state.pricing.roundOff)]);
    box.innerHTML = rows.map(([k, v]) => `<div class="bk-line"><span>${k}</span><span>${v}</span></div>`).join("")
      + `<div class="bk-line" style="font-weight:800;border-top:1px solid #f4d9bf;margin-top:6px;padding-top:8px"><span>Total</span><span>${state.pricing.final === 0 ? "FREE" : money(state.pricing.total)}</span></div>`;
  }

  function paintNext(c) {
    const btn = $("bk-next");
    if (state.step === 1) {
      btn.disabled = !c.complete || state.closed;
      btn.textContent = state.closed ? "Booking closed" : "Continue";
    } else if (state.step === 2) {
      btn.disabled = state.closed;
      btn.textContent = "Continue";
    } else if (state.step === 3) {
      const agreed = $("bk-terms").checked;
      btn.disabled = !agreed || state.closed || !c.complete;
      btn.textContent = !agreed ? "Agree to terms to pay" : (state.pricing.final === 0 ? "Get free tickets" : `Pay ${money(state.pricing.total)}`);
    }
  }

  function setStep(n) {
    state.step = n;
    ["bk-step-passes", "bk-step-details", "bk-step-review", "bk-step-done"].forEach((id, i) => {
      $(id).hidden = i + 1 !== n && !(n === 4 && id === "bk-step-done");
    });
    if (n === 4) {
      $("bk-step-passes").hidden = true;
      $("bk-step-details").hidden = true;
      $("bk-step-review").hidden = true;
      $("bk-step-done").hidden = false;
    }
    const titles = ["Choose your passes", "Your details", "Review & pay", "Tickets ready"];
    const labels = ["Step 1 of 3 · Passes", "Step 2 of 3 · Details", "Step 3 of 3 · Review & pay", "Done"];
    $("bk-title").textContent = titles[n - 1];
    $("bk-step-label").textContent = labels[n - 1];
    $("bk-bar-fill").style.width = n >= 4 ? "100%" : `${n * 33.33}%`;
    $("bk-foot").hidden = n === 4;
    $("bk-back").hidden = n === 4;
    if (n === 3) renderReview();
    refreshPrice();
    $("bk-body").scrollTop = 0;
  }

  function renderLines() {
    const host = $("bk-lines");
    if (!state.loaded) return;
    $("bk-types-loading").hidden = true;
    state.lines.forEach(ensureSelection);
    host.innerHTML = state.lines.map((line, index) => {
      const selected = state.types.find((t) => t.id === line.ticketTypeId);
      const filtered = state.types.filter((t) => matchesDay(t, line.dayFilter));
      const tabs = DAY_FILTERS.map((f) => `<button type="button" data-filter="${line.id}" data-day="${f.key}" class="rounded-full px-3 py-1 text-xs font-bold ${line.dayFilter === f.key ? "bg-brand-dark text-paw-lemon" : "bg-white border border-[#e7dff3]"}">${f.label}</button>`).join("");
      const cards = filtered.map((type) => {
        const on = line.ticketTypeId === type.id;
        const sold = type.soldOut;
        let avail = "";
        if (sold) avail = "Sold out";
        else if (type.remaining !== null && type.remaining !== undefined && type.remaining <= 20) avail = `${type.remaining} left`;
        const detail = [type.validDayLabel, type.description].filter((part, i, all) => part && all.indexOf(part) === i).join(" · ");
        return `<button type="button" class="bk-pass w-full text-left" data-pick="${line.id}" data-type="${type.id}" aria-pressed="${on}" ${sold ? "disabled" : ""}>
          <span class="flex items-start justify-between gap-3">
            <span><span class="block font-extrabold">${type.label}</span>${detail ? `<span class="block text-sm text-gray-500">${detail}</span>` : ""}</span>
            <span class="text-right"><span class="block font-extrabold">${sold ? "Sold out" : money(type.price)}</span>${avail && !sold ? `<span class="block text-xs text-gray-500">${avail}</span>` : ""}</span>
          </span>
        </button>`;
      }).join("") || `<p class="text-sm text-gray-500">No passes for this day. Try another day or Full festival.</p>`;
      const qty = `<div class="mt-2 flex items-center justify-between gap-3" ${line.ticketTypeId ? "" : "hidden"}>
        <span class="text-sm font-semibold text-gray-500">Qty for this pass</span>
        <div class="bk-qty">
          <button type="button" data-qty="${line.id}" data-dir="-1" aria-label="Fewer">−</button>
          <span>${line.quantity}</span>
          <button type="button" data-qty="${line.id}" data-dir="1" aria-label="More">+</button>
        </div>
      </div>`;
      return `<div class="mb-4 rounded-2xl bg-[#f7f2fb] p-3">
        <div class="mb-2 flex items-center justify-between"><p class="text-sm font-extrabold">Pass ${index + 1}${selected ? ` · ${selected.label}` : ""}</p>${state.lines.length > 1 ? `<button type="button" class="text-sm font-bold text-paw-magenta" data-remove="${line.id}">Remove</button>` : ""}</div>
        <div class="mb-2 flex flex-wrap gap-2">${tabs}</div>
        ${cards}
        ${qty}
      </div>`;
    }).join("");
    $("bk-add-line").hidden = state.lines.length >= MAX_LINES;
  }

  function renderReview() {
    const c = cart();
    $("bk-review-passes").innerHTML = c.rows.map((r) => `<div class="bk-line"><span>${r.qty} × ${r.label}</span><span>${money(r.total)}</span></div>`).join("");
    const g = readGuest(false);
    const pet = g.bringingPet ? ` · Pet: ${g.petName} (${g.petNature}, ${g.petSize})` : "";
    $("bk-review-details").textContent = `${g.name || "—"}\n${g.email || ""} · +91 ${g.phone || ""}${pet}`.replace("\n", " ");
    $("bk-review-details").innerHTML = `<span class="block text-base">${g.name || "—"}</span><span class="block text-gray-500">${g.email || ""} · +91 ${g.phone || ""}</span>${g.bringingPet ? `<span class="block text-gray-600">Pet: ${g.petName} · ${g.petNature} · ${g.petSize}</span>` : ""}`;
  }

  function isTransientStartupStatus(status) {
    return status === 500 || status === 502 || status === 503 || status === 504;
  }

  function wait(ms) {
    return new Promise((resolve) => setTimeout(resolve, ms));
  }

  function showCatalogLoading(message) {
    const el = $("bk-types-loading");
    if (!el) return;
    el.hidden = false;
    el.textContent = message;
  }

  async function fetchWithStartupRetry(url) {
    const maxAttempts = 8;
    const retryDelayMs = 4000;
    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        const res = await fetch(url);
        if (isTransientStartupStatus(res.status) && attempt < maxAttempts) {
          showCatalogLoading("Booking is waking up. This can take a moment…");
          await wait(retryDelayMs);
          continue;
        }
        return res;
      } catch (err) {
        if (attempt < maxAttempts) {
          showCatalogLoading("Booking is waking up. This can take a moment…");
          await wait(retryDelayMs);
          continue;
        }
        throw err;
      }
    }
  }

  async function loadCatalog() {
    if (state.loading || state.loaded) return;
    state.loading = true;
    showCatalogLoading("Loading ticket options…");
    try {
      const [typesRes, configRes] = await Promise.all([
        fetchWithStartupRetry(`${cfg.API_BASE}/api/events/${cfg.EVENT_ID}/ticket-types`),
        fetchWithStartupRetry(`${cfg.API_BASE}/api/events/${cfg.EVENT_ID}/config`),
      ]);
      if (!typesRes.ok) throw new Error("Failed to load");
      const typesData = await typesRes.json();
      if (configRes.ok) {
        const configData = await configRes.json();
        const c = configData.config || {};
        state.event.name = c.name || state.event.name;
        state.event.date = c.dateLabel || state.event.date;
        state.event.venue = c.venue || state.event.venue;
        state.event.platformFeeType = c.platformFeeType === "percent" ? "percent" : "flat";
        state.event.platformFee = typeof c.platformFee === "number" ? c.platformFee : 0;
        state.event.platformFeeGstPercent = typeof c.platformFeeGstPercent === "number" ? c.platformFeeGstPercent : 0;
        state.closed = c.isActive === false;
      }
      $("bk-event-line").textContent = `${state.event.name} · ${state.event.date} · ${state.event.venue}`;
      $("bk-pass-err").textContent = "";
      state.types = typesData.ticketTypes || [];
      state.loaded = true;
      if (!state.lines.length) state.lines = [newLine()];
      if (!state.types.length) {
        $("bk-types-loading").textContent = "No passes are on sale right now.";
        $("bk-types-loading").hidden = false;
      }
      renderLines();
      refreshPrice();
    } catch (err) {
      $("bk-types-loading").textContent = "Could not load tickets. Check your connection and try again.";
      $("bk-pass-err").textContent = err.message || "";
    } finally {
      state.loading = false;
    }
  }

  function openBooking() {
    if (!dlg.open) dlg.showModal();
    document.getElementById("mobile-menu")?.classList.add("hidden");
    setStep(state.guest ? state.step : 1);
    loadCatalog();
    if (!window.Razorpay) {
      const s = document.createElement("script");
      s.src = "https://checkout.razorpay.com/v1/checkout.js";
      document.head.appendChild(s);
    }
  }

  document.querySelectorAll("[data-open-booking]").forEach((el) => {
    el.addEventListener("click", (event) => {
      event.preventDefault();
      openBooking();
    });
  });
  $("bk-close").addEventListener("click", () => dlg.close());
  dlg.addEventListener("click", (event) => { if (event.target === dlg) dlg.close(); });
  $("bk-back").addEventListener("click", () => {
    if (state.step <= 1) dlg.close();
    else setStep(state.step - 1);
  });
  dlg.querySelectorAll("[data-bk-goto]").forEach((btn) => {
    btn.addEventListener("click", () => setStep(Number(btn.dataset.bkGoto)));
  });

  $("bk-lines").addEventListener("click", (event) => {
    const filter = event.target.closest("[data-filter]");
    const pick = event.target.closest("[data-pick]");
    const qty = event.target.closest("[data-qty]");
    const remove = event.target.closest("[data-remove]");
    if (filter) {
      const line = state.lines.find((l) => l.id === filter.dataset.filter);
      if (!line) return;
      line.dayFilter = filter.dataset.day;
      ensureSelection(line);
      state.coupon = null;
      renderLines();
      refreshPrice();
    } else if (pick && !pick.disabled) {
      const line = state.lines.find((l) => l.id === pick.dataset.pick);
      if (!line) return;
      const duplicate = state.lines.some((l) => l.id !== line.id && l.ticketTypeId === pick.dataset.type);
      if (duplicate) {
        $("bk-pass-err").textContent = "This pass is already added. Increase the quantity on that line.";
        return;
      }
      $("bk-pass-err").textContent = "";
      line.ticketTypeId = pick.dataset.type;
      state.coupon = null;
      renderLines();
      refreshPrice();
    } else if (qty) {
      const line = state.lines.find((l) => l.id === qty.dataset.qty);
      if (!line) return;
      const next = line.quantity + Number(qty.dataset.dir);
      const other = cart().totalQty - line.quantity;
      if (next < 1 || next > 10 || other + next > MAX_TICKETS) return;
      line.quantity = next;
      state.coupon = null;
      renderLines();
      refreshPrice();
    } else if (remove) {
      state.lines = state.lines.filter((l) => l.id !== remove.dataset.remove);
      if (!state.lines.length) state.lines = [newLine()];
      state.coupon = null;
      renderLines();
      refreshPrice();
    }
  });

  $("bk-add-line").addEventListener("click", () => {
    if (state.lines.length >= MAX_LINES) return;
    state.lines.push(newLine());
    state.coupon = null;
    renderLines();
    refreshPrice();
  });

  $("bk-pet").addEventListener("change", () => {
    $("bk-pet-fields").classList.toggle("hidden", !$("bk-pet").checked);
  });
  $("bk-whatsapp").addEventListener("change", () => {
    $("bk-wa-wrap").classList.toggle("hidden", $("bk-whatsapp").checked);
  });
  document.querySelectorAll('input[name="bk-stay"]').forEach((radio) => {
    radio.addEventListener("change", () => {
      $("bk-stay-days-wrap").classList.toggle("hidden", radio.value !== "yes" || !radio.checked);
    });
  });
  const EVENT_TERMS = [
    {
      title: "Tickets are non-refundable",
      summary: "All ticket sales are final. Passes cannot be cancelled, exchanged, or refunded.",
      detail: "Once a pass is purchased, the amount paid is non-refundable. This includes a change of plans, non-attendance, duplicate purchases, and unused passes. Tickets are also non-transferable and stay linked to the name, email, and mobile used at checkout. If the organisers cancel the festival, they will contact ticket holders about the next step.",
    },
    {
      title: "Entry pass & festival access",
      summary: "Your ticket grants entry to PAWSE for the day(s) covered by your pass type only.",
      detail: "PAWSE is a multi-day, open-format community festival. Your purchase is valid solely for the pass category selected at checkout (for example, a single-day pass or a three-day pass). Access is subject to verification at the venue and may be refused if the pass is invalid, duplicated, or misused.",
    },
    {
      title: "Single-day vs three-day passes",
      summary: "A one-day pass is valid on one festival day only. A three-day pass is valid across all three days.",
      detail: "Unless you have explicitly purchased a three-day pass, your ticket applies to one calendar day of the event only. You cannot use a single-day pass on multiple days. If you are unsure which pass you bought, check your ticket type before arriving at the gate.",
    },
    {
      title: "One-time entry (no re-entry)",
      summary: "Each pass allows a single entry. Once you leave the venue, the same pass cannot be used to enter again.",
      detail: "For security and crowd management, entry is one-time per issued pass. Plan your visit accordingly. Re-entry may only be permitted if expressly stated on your pass type or announced officially by the organisers-otherwise, exiting the venue ends your access for that day.",
    },
    {
      title: "Gate entry & QR scan",
      summary: "Present your ticket (QR code) at the main gate. Our team will scan it before you enter.",
      detail: "Entry is permitted only after registration and ticket verification. Arrive with your digital or printed ticket ready. Screenshots are acceptable if clearly readable. Each QR is unique and tied to one attendee. Sharing, duplicating, or attempting multiple entries with the same code is prohibited and may result in cancellation without refund.",
    },
    {
      title: "Activities, shops & stalls",
      summary: "Your entry pass does not include paid workshops, stalls, or add-on experiences.",
      detail: "Inside the festival you may find food vendors, merchandise, charity stalls, and ticketed or paid activities. Those are billed separately by the respective vendor or activity host. Prices and availability are set by each stall or partner; Animals With Humanity is not responsible for third-party charges or service quality.",
    },
    {
      title: "Participating in activities",
      summary: "Follow activity coordinators, respect queues and timings, and never force a pet to take part.",
      detail: "While participating in activities, workshops, games, and competitions, follow the instructions of the respective activity coordinators. Kindly respect queues, activity timings, and designated areas, and do not overcrowd activity spaces. Activities may have age limits, capacity caps, safety rules, or sign-up steps. Participation should always be voluntary for pets. Their well-being takes priority over photographs, games, or entertainment. Please do not force your pet to participate in any activity, game, walk, or interaction. The organisers may pause or refuse participation if rules are not followed.",
    },
    {
      title: "Bringing your pet",
      summary: "PAWSE is proudly pet-friendly. Your pet is your responsibility, and thoughtful paw parenting keeps the day enjoyable for everyone.",
      detail: "PAWSE is proudly pet-friendly. Your pet is your responsibility: please supervise them at all times and take gentle steps to prevent jumping, nipping, knocking over displays, or damaging anyone's belongings. Look after their comfort, hydration, and bathroom needs throughout the day. If your pet seems excited, anxious, or overwhelmed, please guide them to a quieter spot. Thoughtful pet parenting keeps the festival enjoyable for people, pets, and stall teams alike.",
    },
    {
      title: "Interacting with pets",
      summary: "Do not approach, touch, feed, chase, or crowd any pet without the pet parent's consent.",
      detail: "Children must remain under adult supervision throughout the event. Please do not approach, touch, feed, or interact with any pet without the consent of their paw parent. Even with permission, respect the pet's body language and never force an interaction. Do not chase, crowd, surround, pick up, or disturb pets. Allow them their personal space. Please do not feed pets any food from the stalls or your own belongings. Their dietary needs may be different. Please avoid shouting, screaming, or making sudden loud noises around pets. Please respect every paw at the festival, including those who may not have a paw parent with them. Kindness and compassion are not selective.",
    },
    {
      title: "Sustainable, eco-friendly conduct",
      summary: "Bring a reusable bottle and bag, use the bins, and choose the vegan and sustainable options at the event.",
      detail: "Please bring your own reusable water bottle and shopping bags. Let's minimise single-use plastic and make conscious choices. Please do not litter. Use the designated dustbins and help us maintain a clean venue. PAWSE promotes compassionate and sustainable living. We encourage everyone to explore the vegan food options and conscious, sustainable shopping experiences at the event. Please be mindful of food hygiene, waste disposal, and the sustainable practices encouraged at PAWSE. Please be mindful of the performers, speakers, artists, vendors, and fellow visitors.",
    },
    {
      title: "Photography & social media",
      summary: "Photography is welcome. Ask before close-ups of people or their pets, and avoid flash.",
      detail: "Photography is welcome, but please seek permission before photographing people or their pets up close. Avoid flash photography. Official organisers and authorised partners may capture stills and footage for reporting, marketing, and community outreach, including social media. If you prefer not to appear in close-up promotional material, inform a team member on site where reasonably possible.",
    },
    {
      title: "Personal belongings",
      summary: "You are responsible for your belongings. The organisers are not liable for loss, theft, or damage.",
      detail: "Please travel light and secure valuables. Lost-and-found may be operated on a best-effort basis at a designated desk; unclaimed items may be disposed of after the event. Report issues promptly to on-site volunteers.",
    },
    {
      title: "Conduct, safety & removal",
      summary: "Smoking, intoxicants, weapons, and disruptive behaviour are prohibited and can lead to removal without refund.",
      detail: "Smoking, consumption of intoxicants, and any form of inappropriate or disruptive behaviour will not be tolerated. Weapons, firecrackers, explosives, sharp objects, and other hazardous materials are strictly prohibited. Please cooperate with the event team, volunteers, and security personnel at all times. Please report any safety concerns, pet distress, accidents, or incidents to the nearest volunteer or event team member. The PAWSE organising team reserves the right to restrict entry or request any visitor or pet to leave if their presence or behaviour compromises the safety, comfort, or well-being of others. The event team may suspend or revoke entry immediately, without refund. Serious incidents may be reported to the authorities.",
    },
    {
      title: "Incidents, injury & liability",
      summary: "Visitors attend at their own caution. The organisers are not liable for bites, scratches, injuries, or conflicts.",
      detail: "In the event of any unforeseen incident involving pets or visitors, including bites, scratches, injuries, or conflicts between pets or between pets and people, the organisers, PAWSE team, volunteers, and event partners shall not be held responsible or liable for any resulting injury, loss, or damage. All visitors are expected to exercise caution, respect boundaries, and follow the event guidelines at all times.",
    },
    {
      title: "Adoption camp",
      summary: "Meet the paws at the adoption camp only with the rescue team's or volunteers' permission. Adoption is a lifelong commitment.",
      detail: "Interact with the paws at the adoption camp only with the guidance and permission of the rescue team or volunteers. Adoption is a lifelong commitment, so please take time to understand the responsibility involved.",
    },
    {
      title: "Health camps",
      summary: "Follow the veterinary team. Medical procedures need the consent of the paw parent or authorised caregiver.",
      detail: "Please follow the instructions of the veterinary team during health check-ups and vaccination activities. All medical procedures must be undertaken with the consent of the paw parent or authorised caregiver, wherever applicable.",
    },
    {
      title: "Lost, injured pets & emergencies",
      summary: "Tell a volunteer immediately if a pet is lost or injured. Do not handle an unfamiliar, distressed pet alone.",
      detail: "If a pet goes missing, gets injured, or needs immediate assistance, please inform the nearest event volunteer or the designated pet assistance team immediately. Do not attempt to handle an unfamiliar or distressed pet without guidance. Veterinary assistance and first-aid support will be available at designated locations. Please familiarise yourself with the event's assistance points.",
    },
    {
      title: "A shared space",
      summary: "PAWSE is for people, paws, and the planet. This is their space as much as it is ours.",
      detail: "PAWSE is a space for people, paws, and the planet to come together. We want everyone to feel safe, respected, and comfortable. PAWSE is not just a celebration of pets. It is a celebration of coexistence. Let's be mindful of the fact that this is their space as much as it is ours. Let us give every pet the freedom to feel safe, every human the opportunity to connect, and our planet the respect it deserves. Be kind. Be responsible. Be with humanity.",
    },
  ];

  function esc(value) {
    return String(value).replace(/[&<>"']/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch]));
  }

  function renderTerms() {
    const list = $("bk-terms-list");
    if (!list) return;
    list.innerHTML = EVENT_TERMS.map((item, index) => `
      <article class="terms-point">
        <h3 class="terms-point-title">${index + 1}. ${esc(item.title)}</h3>
        <p class="terms-point-summary">${esc(item.summary)}</p>
        <p class="terms-point-detail">${esc(item.detail)}</p>
        <button type="button" class="terms-read-more" aria-expanded="false">Read more</button>
      </article>`).join("");
  }

  const termsDlg = $("bk-terms-modal");
  $("bk-terms").addEventListener("change", refreshPrice);
  renderTerms();
  function openTerms() {
    if (termsDlg && !termsDlg.open) termsDlg.showModal();
  }
  function closeTerms() {
    if (termsDlg?.open) termsDlg.close();
  }
  $("bk-terms-open").addEventListener("click", (event) => {
    event.preventDefault();
    event.stopPropagation();
    openTerms();
  });
  $("bk-terms-close")?.addEventListener("click", closeTerms);
  $("bk-terms-agree")?.addEventListener("click", () => {
    $("bk-terms").checked = true;
    refreshPrice();
    closeTerms();
  });
  termsDlg?.addEventListener("click", (event) => {
    if (event.target === termsDlg) closeTerms();
  });
  termsDlg?.addEventListener("click", (event) => {
    const btn = event.target.closest(".terms-read-more");
    if (!btn) return;
    const point = btn.closest(".terms-point");
    const open = point.classList.toggle("open");
    btn.setAttribute("aria-expanded", open ? "true" : "false");
    btn.textContent = open ? "Show less" : "Read more";
  });
  dlg.addEventListener("close", closeTerms);

  function clearErrs() {
    ["bk-name-err", "bk-email-err", "bk-phone-err", "bk-wa-err", "bk-pet-name-err", "bk-pet-nature-err", "bk-pet-desc-err", "bk-pet-size-err", "bk-pass-err", "bk-pay-err"].forEach((id) => {
      if ($(id)) $(id).textContent = "";
    });
  }

  function readGuest(validate) {
    const name = $("bk-name").value.trim();
    const email = $("bk-email").value.trim();
    const phone = $("bk-phone").value.trim().replace(/\s/g, "");
    const onWa = $("bk-whatsapp").checked;
    const wa = onWa ? phone : $("bk-whatsapp-num").value.trim().replace(/\s/g, "");
    const city = $("bk-city").value.trim();
    const requireStay = document.querySelector('input[name="bk-stay"]:checked')?.value === "yes";
    const stayRaw = $("bk-stay-days").value.trim();
    const stayDays = requireStay && stayRaw ? parseInt(stayRaw, 10) : null;
    const bringingPet = $("bk-pet").checked;
    const petName = $("bk-pet-name").value.trim();
    const petNature = $("bk-pet-nature").value;
    const petNatureDescription = $("bk-pet-desc").value.trim();
    const petSize = $("bk-pet-size").value;
    if (validate) {
      clearErrs();
      let ok = true;
      if (name.length < 2) { $("bk-name-err").textContent = "Please enter your full name"; ok = false; }
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { $("bk-email-err").textContent = "Please enter a valid email"; ok = false; }
      if (!/^[6-9]\d{9}$/.test(phone)) { $("bk-phone-err").textContent = "Enter a valid 10-digit mobile number"; ok = false; }
      if (!onWa && wa && !/^[6-9]\d{9}$/.test(wa)) { $("bk-wa-err").textContent = "Enter a valid WhatsApp number"; ok = false; }
      if (bringingPet) {
        if (!petName) { $("bk-pet-name-err").textContent = "Please enter your pet's name"; ok = false; }
        if (!petNature) { $("bk-pet-nature-err").textContent = "Please choose the nature of your pet"; ok = false; }
        if (petNature === "Other" && petNatureDescription.length < 2) { $("bk-pet-desc-err").textContent = "Please describe their nature"; ok = false; }
        if (!petSize) { $("bk-pet-size-err").textContent = "Please choose a size"; ok = false; }
      }
      if (!ok) return null;
    }
    return {
      name, email, phone, whatsapp: wa || phone, city, requireStay,
      stayDays: Number.isFinite(stayDays) ? stayDays : null,
      bringingPet, petName: bringingPet ? petName : "", petNature: bringingPet ? petNature : "",
      petNatureDescription: bringingPet ? petNatureDescription : "", petSize: bringingPet ? petSize : "",
    };
  }

  async function applyCoupon() {
    const code = $("bk-coupon").value.trim().toUpperCase();
    const msg = $("bk-coupon-msg");
    const c = cart();
    if (!code) { msg.textContent = "Enter a coupon code"; return; }
    if (!c.complete) { msg.textContent = "Choose your passes first"; return; }
    const guest = readGuest(false);
    msg.textContent = "Checking…";
    try {
      const res = await fetch(`${cfg.API_BASE}/api/coupon/validate`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, eventId: cfg.EVENT_ID, phone: guest.phone, lineItems: c.lineItems }),
      });
      const data = await res.json();
      if (!res.ok || !data.valid) {
        state.coupon = null;
        msg.textContent = data.error || "Invalid coupon";
        refreshPrice();
        return;
      }
      state.coupon = data.coupon;
      state.pricing.original = data.pricing.originalAmount;
      state.pricing.discount = data.pricing.discountAmount;
      state.pricing.final = data.pricing.finalAmount;
      state.pricing.bogo = Boolean(data.pricing.bogoExtra);
      msg.textContent = data.pricing.bogoExtra ? "Coupon applied. Extra ticket added." : `Coupon applied. You save ${money(data.pricing.discountAmount)}.`;
      refreshPrice();
    } catch (err) {
      msg.textContent = err.message || "Could not check that coupon";
    }
  }
  $("bk-coupon-apply").addEventListener("click", applyCoupon);

  async function pay() {
    const c = cart();
    const guest = readGuest(true);
    if (!guest || !c.complete) return;
    if (!$("bk-terms").checked) {
      $("bk-pay-err").textContent = "Please agree to the terms to continue";
      return;
    }
    const btn = $("bk-next");
    btn.disabled = true;
    btn.textContent = "Creating order…";
    $("bk-pay-err").textContent = "";
    try {
      const res = await fetch(`${cfg.API_BASE}/api/payment/create-order`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          name: guest.name,
          email: guest.email,
          phone: guest.phone,
          whatsapp: guest.whatsapp,
          imageUrl: "",
          eventId: cfg.EVENT_ID,
          couponCode: state.coupon?.code || null,
          lineItems: c.lineItems,
          needYogaMat: false,
          city: guest.city,
          requireStay: guest.requireStay,
          stayDays: guest.stayDays,
          bringingPet: guest.bringingPet,
          petName: guest.petName,
          petNature: guest.petNature,
          petNatureDescription: guest.petNatureDescription,
          petSize: guest.petSize,
        }),
      });
      const order = await res.json();
      if (!res.ok) throw new Error(order.error || "Could not start payment");
      if (order.free) {
        showTickets(order.ticketIds || [order.ticketId], order.bogoTicketIds || (order.bogoTicketId ? [order.bogoTicketId] : []));
        return;
      }
      if (!window.Razorpay) throw new Error("Payment window is still loading. Try again in a moment.");
      btn.textContent = "Opening payment…";
      const rzp = new window.Razorpay({
        key: order.keyId,
        order_id: order.orderId,
        amount: order.amount,
        currency: order.currency || "INR",
        name: state.event.name,
        description: `${c.totalQty} ticket(s) · ${state.event.date}`,
        prefill: { name: guest.name, email: guest.email, contact: `+91${guest.phone}` },
        theme: { color: "#7a27a9" },
        modal: {
          ondismiss: () => {
            // Modal dialogs sit in the top layer, so checkout can only be used after this popup is closed.
            document.body.classList.remove("bk-checkout");
            if (!dlg.open) dlg.showModal();
            setStep(3);
          },
        },
        handler: async (response) => {
          document.body.classList.remove("bk-checkout");
          if (!dlg.open) dlg.showModal();
          setStep(3);
          btn.disabled = true;
          btn.textContent = "Verifying payment…";
          try {
            const verifyRes = await fetch(`${cfg.API_BASE}/api/payment/verify`, {
              method: "POST",
              headers: { "Content-Type": "application/json" },
              body: JSON.stringify({
                razorpay_order_id: response.razorpay_order_id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              }),
            });
            const verifyData = await verifyRes.json();
            if (!verifyRes.ok) throw new Error(verifyData.error || "Verification failed");
            showTickets(verifyData.ticketIds || [verifyData.ticketId], verifyData.bogoTicketIds || (verifyData.bogoTicketId ? [verifyData.bogoTicketId] : []));
          } catch (err) {
            $("bk-pay-err").textContent = `${err.message}. If money was deducted, use My tickets with the same email or mobile.`;
            refreshPrice();
          }
        },
      });
      closeTerms();
      if (dlg.open) dlg.close();
      document.body.classList.add("bk-checkout");
      rzp.open();
    } catch (err) {
      document.body.classList.remove("bk-checkout");
      if (!dlg.open) dlg.showModal();
      setStep(3);
      $("bk-pay-err").textContent = err.message || "Something went wrong";
      refreshPrice();
    }
  }

  function ticketUrl(ids) {
    return `ticket.html?ids=${(ids || []).map((id) => encodeURIComponent(id)).join(",")}`;
  }

  function showTickets(ids, bogoIds) {
    const all = [...(ids || []), ...(bogoIds || [])].filter(Boolean);
    state.ticketIds = all;
    const url = ticketUrl(all);
    document.body.classList.remove("bk-checkout");
    $("bk-done-list").innerHTML = all.map((id) => `<a class="bk-card block font-extrabold text-paw-purple" href="ticket.html?id=${encodeURIComponent(id)}" target="_blank" rel="noopener">${id}</a>`).join("")
      || `<p class="text-sm">Your tickets are ready. Open My tickets with the email or mobile you used.</p>`;
    $("bk-download-err").textContent = "";
    $("bk-download-all").disabled = !all.length;
    $("bk-download-all").textContent = "Download all";
    if (!dlg.open) dlg.showModal();
    setStep(4);
    if (all.length) window.open(url, "_blank");
  }

  async function downloadAllTickets() {
    const ids = state.ticketIds || [];
    const btn = $("bk-download-all");
    if (!ids.length) return;
    btn.disabled = true;
    btn.textContent = "Preparing…";
    $("bk-download-err").textContent = "";
    const frame = document.createElement("iframe");
    frame.setAttribute("aria-hidden", "true");
    frame.style.cssText = "position:fixed;left:-12000px;top:0;width:920px;height:1600px;border:0;";
    frame.src = ticketUrl(ids);
    document.body.appendChild(frame);
    try {
      await new Promise((resolve, reject) => {
        const started = Date.now();
        const tick = () => {
          const doc = frame.contentDocument;
          const cards = doc ? doc.querySelectorAll(".ticket") : [];
          if (cards.length) return resolve();
          if ((doc && doc.body && doc.body.innerText.includes("couldn't find this ticket")) || Date.now() - started > 20000) {
            return reject(new Error("Could not prepare the tickets for download"));
          }
          setTimeout(tick, 250);
        };
        frame.addEventListener("load", tick);
        tick();
      });
      const downloadBtn = frame.contentDocument.getElementById("download-btn");
      if (!downloadBtn) throw new Error("Could not prepare the tickets for download");
      downloadBtn.click();
      await new Promise((resolve) => {
        const started = Date.now();
        const tick = () => {
          const current = frame.contentDocument.getElementById("download-btn");
          if (!current || (!current.disabled && current.textContent.includes("Download")) || Date.now() - started > 20000) return resolve();
          setTimeout(tick, 250);
        };
        setTimeout(tick, 400);
      });
    } catch (err) {
      $("bk-download-err").textContent = err.message || "Could not download tickets";
    } finally {
      frame.remove();
      btn.disabled = false;
      btn.textContent = "Download all";
    }
  }

  $("bk-download-all").addEventListener("click", () => {
    downloadAllTickets();
  });

  $("bk-book-more").addEventListener("click", () => {
    state.guest = null;
    state.coupon = null;
    state.ticketIds = [];
    state.lines = [newLine()];
    $("bk-terms").checked = false;
    $("bk-coupon").value = "";
    $("bk-coupon-msg").textContent = "";
    $("bk-download-err").textContent = "";
    renderLines();
    setStep(1);
  });

  $("bk-next").addEventListener("click", () => {
    if (state.step === 1) {
      if (!cart().complete) {
        $("bk-pass-err").textContent = "Choose a pass for each line";
        return;
      }
      setStep(2);
    } else if (state.step === 2) {
      const guest = readGuest(true);
      if (!guest) return;
      state.guest = guest;
      setStep(3);
    } else if (state.step === 3) {
      pay();
    }
  });

  loadCatalog();
})();
