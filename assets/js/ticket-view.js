(() => {
  const cfg = window.PAWSE_BOOKING;
  const root = document.getElementById("ticket-root");
  const status = document.getElementById("ticket-status");
  const params = new URLSearchParams(window.location.search);
  const ids = (params.get("ids") || params.get("id") || "").split(",").map((s) => s.trim()).filter(Boolean);

  function card(ticket) {
    const pet = ticket.bringingPet
      ? `<p class="mt-2 text-sm text-gray-600">Pet: ${ticket.petName || "—"} · ${ticket.petNature || ""} · ${ticket.petSize || ""}</p>`
      : "";
    return `<article class="mt-4 overflow-hidden rounded-[28px] bg-white text-brand-dark shadow-xl">
      <div class="bg-paw-lime px-5 py-4 text-brand-dark">
        <p class="text-xs font-extrabold tracking-widest">PAWSE</p>
        <h1 class="text-2xl font-extrabold">${ticket.ticketTypeLabel || "Entry pass"}</h1>
        <p class="text-sm font-semibold">${ticket.validDayLabel || cfg.EVENT_DATE}</p>
      </div>
      <div class="px-5 py-4">
        <p class="text-xl font-extrabold">${ticket.holderName || ticket.name || ""}</p>
        <p class="text-sm text-gray-500">${ticket.phone || ""}</p>
        ${pet}
        <canvas class="qr mx-auto mt-4" data-qr="${ticket.qrData || ticket.ticketId}" width="220" height="220"></canvas>
        <p class="text-center font-extrabold tracking-wide">${ticket.ticketId}</p>
        <p class="text-center text-xs text-gray-500">Show this at the gate. One entry.</p>
      </div>
    </article>`;
  }

  if (!ids.length) {
    status.textContent = "No ticket id was provided.";
    return;
  }

  Promise.all(ids.map((id) => fetch(`${cfg.API_BASE}/api/ticket/${encodeURIComponent(id)}`).then((r) => r.json().then((d) => ({ ok: r.ok, d })))))
    .then((rows) => {
      const tickets = rows.filter((r) => r.ok && r.d.ticket).map((r) => r.d.ticket);
      if (!tickets.length) {
        status.textContent = "We could not find that ticket.";
        return;
      }
      status.remove();
      root.insertAdjacentHTML("beforeend", tickets.map(card).join(""));
      root.querySelectorAll(".qr").forEach((canvas) => {
        if (window.QRCode) {
          QRCode.toCanvas(canvas, canvas.dataset.qr, { width: 220, margin: 1 });
        }
      });
    })
    .catch(() => { status.textContent = "Could not load the ticket. Try again."; });
})();