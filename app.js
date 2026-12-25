/* Dukaan Sahayak - Main Application UI, Events, Modals, Receipts & Scanner */
(function () {
  "use strict";
  const DS = window.DS;
  const ST = DS.store;
  const WA = DS.whatsapp;
  const AI = DS.ai;

  const esc = (s) =>
    String(s === null || s === undefined ? "" : s).replace(/[&<>"']/g, (c) => "&#" + c.charCodeAt(0) + ";");

  const ICONS = {
    home: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 10.5 12 3l9 7.5V20a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/></svg>',
    bill: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M6 2h12v20l-3-2-3 2-3-2-3 2z"/><path d="M9 7h6M9 11h6M9 15h4"/></svg>',
    stock: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 2 3 7v10l9 5 9-5V7z"/><path d="M3 7l9 5 9-5M12 12v10"/></svg>',
    due: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2"/><circle cx="9" cy="7" r="4"/><path d="M19 8v6M22 11h-6"/></svg>',
    reports: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M3 3v18h18"/><rect x="7" y="12" width="3" height="6"/><rect x="12" y="8" width="3" height="10"/><rect x="17" y="5" width="3" height="13"/></svg>',
    ai: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><path d="M12 3l1.8 4.8L19 9.5l-4.5 2.4L13 17l-2.2-4.6L6 10l4.6-2.2z"/><circle cx="19" cy="18" r="2"/></svg>',
    more: '<svg class="ico" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2"><circle cx="5" cy="12" r="1.5"/><circle cx="12" cy="12" r="1.5"/><circle cx="19" cy="12" r="1.5"/></svg>'
  };

  let S = ST.loadState();
  // Persist migrated schema smoothly without losing legacy keys
  ST.saveState(S);

  const ui = {
    tab: "home",
    // Billing
    cart: {}, // itemId -> qty
    billSearch: "",
    billCat: "ALL",
    billDiscountType: "flat",
    billDiscountInput: "",
    billCustomerId: "",
    billSubmitting: false,
    // Stock
    stockSearch: "",
    stockCat: "ALL",
    stockFilter: "ALL", // ALL | LOW | EXPIRING | EXPIRED
    stockSub: "list", // list | history
    editingItemId: null,
    // Udhaar & Customers
    dueSearch: "",
    dueFilter: "ALL", // ALL | PENDING | OVER7 | OVER14 | SETTLED
    dueSub: "customers", // customers | ledger
    // Reports
    reportRange: 30,
    reportChart: "daily", // daily | weekly | monthly
    // More
    moreSub: "suppliers", // suppliers | backup | settings
    // AI
    aiTaskText: "",
    aiBusy: false,
    aiLog: [],
    aiReply: "",
    aiDrafts: [],
    aiPendingActions: [],
    aiBefore: null,
    aiPhoto: null,
    aiPhotoUrl: "",
    aiHealth: null,
    aiAccessToken: "", // session-only memory, never saved in localStorage
    // Batch WhatsApp queue
    waQueue: null, // { list: customerId[], idx: 0, lang, opened: 0 }
    // Active scanner stream
    scannerStream: null,
    scannerTimer: null
  };

  const T = (key) => DS.t(key, DS.lang(S));

  function toast(message, kind) {
    const root = document.getElementById("toast-root");
    if (!root) return;
    const el = document.createElement("div");
    el.className = `toast ${kind || "ok"}`;
    el.textContent = message;
    root.appendChild(el);
    setTimeout(() => {
      el.remove();
    }, 3400);
  }

  function closeModal() {
    stopScanner();
    const root = document.getElementById("modal-root");
    if (root) root.innerHTML = "";
  }

  function openModal(html, opts) {
    opts = opts || {};
    const root = document.getElementById("modal-root");
    if (!root) return;
    root.innerHTML =
      `<div class="modal-backdrop" data-act="modal-backdrop">` +
      `<div class="modal ${opts.wide ? "modal-wide" : ""}" role="dialog" aria-modal="true">${html}</div>` +
      `</div>`;
  }

  function confirmDialog(title, body, confirmLabel, onConfirm, danger) {
    openModal(
      `<div class="modal-head"><h3 class="modal-title">${esc(title)}</h3><button class="modal-close" data-act="close-modal" aria-label="Close">×</button></div>` +
      `<p style="margin:6px 0 12px;">${esc(body)}</p>` +
      `<div class="modal-foot">` +
      `<button class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button>` +
      `<button class="btn ${danger ? "btn-danger" : ""}" id="dlg-confirm-btn">${esc(confirmLabel || T("confirm"))}</button>` +
      `</div>`
    );
    const btn = document.getElementById("dlg-confirm-btn");
    if (btn) {
      btn.addEventListener("click", () => {
        closeModal();
        onConfirm();
      });
    }
  }

  function downloadFile(filename, content, mime) {
    const blob = new Blob([content], { type: mime });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function fmtDate(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleDateString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric"
    });
  }

  function fmtDateTime(ts) {
    if (!ts) return "—";
    return new Date(ts).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      hour: "2-digit",
      minute: "2-digit"
    });
  }

  function cartLines() {
    const out = [];
    for (const [itemId, qty] of Object.entries(ui.cart)) {
      const it = ST.findItem(S, itemId);
      if (it && qty > 0) out.push({ it, qty });
    }
    return out;
  }

  function cartTotals() {
    const lines = cartLines();
    const subtotal = ST.round2(lines.reduce((sum, l) => sum + l.qty * l.it.p, 0));
    const discVal = Number(ui.billDiscountInput) || 0;
    let discount = 0;
    if (discVal > 0) {
      discount = ui.billDiscountType === "percent" ? ST.round2((subtotal * Math.min(100, discVal)) / 100) : ST.round2(discVal);
      if (discount > subtotal) discount = subtotal;
    }
    const total = ST.round2(Math.max(0, subtotal - discount));
    const count = lines.reduce((sum, l) => sum + l.qty, 0);
    return { lines, subtotal, discount, total, count };
  }

  // ---- Navigation & Chrome ----
  function navItems() {
    return [
      ["home", T("nav_home"), ICONS.home],
      ["bill", T("nav_bill"), ICONS.bill],
      ["stock", T("nav_stock"), ICONS.stock],
      ["due", T("nav_due"), ICONS.due],
      ["reports", T("nav_reports"), ICONS.reports],
      ["ai", T("nav_ai"), ICONS.ai],
      ["more", T("nav_more"), ICONS.more]
    ];
  }

  function langSwitcherHtml() {
    const cur = DS.lang(S);
    return (
      `<div class="lang-pill" role="group" aria-label="Language">` +
      `<button class="${cur === "en" ? "on" : ""}" data-act="set-lang" data-val="en">EN</button>` +
      `<button class="${cur === "hg" ? "on" : ""}" data-act="set-lang" data-val="hg">HG</button>` +
      `<button class="${cur === "hi" ? "on" : ""}" data-act="set-lang" data-val="hi">हिं</button>` +
      `</div>`
    );
  }

  function renderChrome() {
    const shop = S.settings.shopName || "Dukaan Sahayak";
    const items = navItems();
    const navHtml = items
      .map(
        ([k, label, ico]) =>
          `<button class="nav-btn ${ui.tab === k ? "on" : ""}" data-act="tab" data-val="${k}" aria-current="${ui.tab === k ? "page" : "false"}">${ico}<span>${esc(label)}</span></button>`
      )
      .join("");

    document.getElementById("topbar-shop").textContent = shop;
    document.getElementById("sidebar-shop").textContent = shop;
    document.getElementById("topbar-lang").innerHTML = langSwitcherHtml();
    document.getElementById("sidebar-lang").innerHTML = langSwitcherHtml();
    document.getElementById("bottom-nav").innerHTML = navHtml;
    document.getElementById("side-nav").innerHTML = navHtml;
  }

  // ---- View: Dashboard (Today) ----
  function viewHome() {
    const st = ST.getDashboardStats(S);
    const totalAlerts = st.lowStockCount + st.expiringCount + st.expiredCount;

    const kpis =
      `<div class="kpi-grid">` +
      `<div class="kpi kpi-brand"><div class="kpi-label">${esc(T("kpi_sales"))}</div><div class="kpi-value">${DS.fmtINR(st.todaySalesTotal)}</div><div class="kpi-foot">${st.todayBillsCount} bill(s) · ${st.todaySalesLinesCount} item line(s)</div></div>` +
      `<div class="kpi kpi-accent"><div class="kpi-label">${esc(T("kpi_udhaar"))}</div><div class="kpi-value">${DS.fmtINR(st.totalPendingUdhaar)}</div><div class="kpi-foot">${st.pendingCustomersCount} pending customer(s)</div></div>` +
      `<div class="kpi kpi-pri"><div class="kpi-label">${esc(T("kpi_products"))}</div><div class="kpi-value">${st.totalProducts}</div><div class="kpi-foot">${st.lowStockCount} low stock</div></div>` +
      `<div class="kpi ${totalAlerts > 0 ? "kpi-bad" : "kpi-ok"}"><div class="kpi-label">${esc(T("kpi_alerts"))}</div><div class="kpi-value">${totalAlerts}</div><div class="kpi-foot">${st.expiredCount} expired · ${st.expiringCount} expiring</div></div>` +
      `</div>`;

    const quick =
      `<div class="quick-grid">` +
      `<button class="quick-btn" data-act="tab" data-val="bill"><span class="quick-dot">₹</span><span>${esc(T("qa_bill"))}</span></button>` +
      `<button class="quick-btn" data-act="quick-stock"><span class="quick-dot">+</span><span>${esc(T("qa_stock"))}</span></button>` +
      `<button class="quick-btn" data-act="open-cust-modal"><span class="quick-dot">👤</span><span>${esc(T("qa_customer"))}</span></button>` +
      `<button class="quick-btn" data-act="tab" data-val="due"><span class="quick-dot">📒</span><span>${esc(T("qa_udhaar"))}</span></button>` +
      `<button class="quick-btn" data-act="tab" data-val="ai"><span class="quick-dot">✦</span><span>${esc(T("qa_ai"))}</span></button>` +
      `</div>`;

    const expiredSec = st.plan.bad.length
      ? `<h2 class="sec-title">${esc(T("sec_expired"))}</h2>` +
        st.plan.bad
          .map(
            (i) =>
              `<div class="card card-tight card-bad"><div class="card-row-nowrap"><div><b>${esc(i.n)}</b><div class="muted text-bad">Expired: ${esc(i.e)} · ${i.q} ${esc(T("left"))}</div></div><button class="btn btn-sm btn-soft" data-act="edit-item" data-val="${esc(i.id)}">${esc(T("edit"))}</button></div></div>`
          )
          .join("")
      : "";

    const lowSec =
      `<h2 class="sec-title"><span>${esc(T("sec_low"))}</span>${st.plan.order.length ? `<button class="btn btn-sm btn-wa" data-act="open-supplier-order">${esc(T("send_order"))}</button>` : ""}</h2>` +
      (st.plan.order.length
        ? st.plan.order
            .slice(0, 6)
            .map(
              (o) =>
                `<div class="card card-tight card-warn"><div class="card-row-nowrap"><div><b>${esc(o.item.n)}</b><div class="muted">${o.item.q} ${esc(T("left"))} (min ${o.item.minQty})${o.daysLeftStock < 999 ? ` · ~${o.daysLeftStock}d cover` : ""}</div></div><span class="badge badge-accent">Order ~${o.suggested}</span></div></div>`
            )
            .join("")
        : `<div class="card card-tight muted">All products are above their minimum stock threshold.</div>`);

    const expiringSec =
      `<h2 class="sec-title">${esc(T("sec_expiring"))}</h2>` +
      (st.plan.first.length
        ? st.plan.first
            .map(
              (i) =>
                `<div class="card card-tight card-warn"><div class="card-row-nowrap"><div><b>${esc(i.n)}</b><div class="muted text-warn">${ST.daysLeft(i)} ${esc(T("days"))} left (${esc(i.e)}) · ${i.q} pcs</div></div><span class="badge badge-brand">${DS.fmtINR(i.q * i.p)}</span></div></div>`
            )
            .join("") +
          `<div class="card card-tight card-brand"><div class="card-row"><div><b>${esc(T("money_risk"))}: ${DS.fmtINR(st.riskValue)}</b><div class="muted">Stock expiring within 3 days</div></div><button class="btn btn-sm" data-act="ai-prompt" data-val="Suggest one simple offer to sell items near expiry without a loss. Never include expired items. Do not change records.">${esc(T("ai_offer"))}</button></div></div>`
        : `<div class="card card-tight muted">No stock expiring in the next 3 days.</div>`);

    const askSec =
      `<h2 class="sec-title"><span>${esc(T("sec_ask"))}</span>${st.plan.ask.length ? `<button class="btn btn-sm btn-wa" data-act="start-wa-queue">${esc(T("remind_all"))}</button>` : ""}</h2>` +
      (st.plan.ask.length
        ? st.plan.ask
            .slice(0, 5)
            .map((c) => {
              const days = ST.dueAge(c.oldestPendingAt || c.createdAt);
              const ph = ST.formatPhoneDisplay(c.phone);
              return (
                `<div class="card card-tight"><div class="card-row-nowrap">` +
                `<div><b>${esc(c.n)}</b> <span class="badge ${days > 14 ? "badge-bad" : "badge-accent"}">${days} ${esc(T("days"))}</span>` +
                `<div class="muted">${DS.fmtINR(c.balance)} pending${ph ? " · " + esc(ph) : " · No phone saved"}</div></div>` +
                `<button class="btn btn-sm btn-wa" data-act="wa-remind" data-val="${esc(c.id)}">${esc(T("remind_wa"))}</button>` +
                `</div></div>`
              );
            })
            .join("")
        : `<div class="card card-tight muted">No pending udhaar balances. Great job!</div>`);

    const todayTxSec =
      `<div class="card"><h3 class="card-title">${esc(T("sec_today_tx"))}</h3>` +
      (st.todayBills.length
        ? st.todayBills
            .map(
              (b) =>
                `<div class="cart-line"><div><b>${esc(b.billNo)}</b> <span class="badge ${b.paymentType === "credit" ? "badge-accent" : "badge-ok"}">${b.paymentType === "credit" ? "Udhaar" : "Cash"}</span><div class="muted">${fmtDateTime(b.t)}${b.customerName ? " · " + esc(b.customerName) : ""}</div></div>` +
                `<div class="btn-group"><b>${DS.fmtINRDec(b.total)}</b><button class="btn btn-sm btn-soft" data-act="view-bill" data-val="${esc(b.id)}">Receipt</button></div></div>`
            )
            .join("")
        : `<div class="muted">No bills created today yet.</div>`) +
      `</div>`;

    const recPaySec =
      `<div class="card"><h3 class="card-title">${esc(T("sec_rec_pay"))}</h3>` +
      (st.recentPayments.length
        ? st.recentPayments
            .map(
              (l) =>
                `<div class="cart-line"><div><b>${esc(l.customerName)}</b><div class="muted">${fmtDateTime(l.t)} · ${esc(l.note)}</div></div><b class="text-ok">+${DS.fmtINR(l.paid)}</b></div>`
            )
            .join("")
        : `<div class="muted">No payments recorded yet.</div>`) +
      `</div>`;

    const savedSec =
      `<div class="card card-brand"><h3 class="card-title">${esc(T("money_saved"))}</h3>` +
      `<div class="grid-2">` +
      `<div><div class="muted">${esc(T("udhaar_rec"))}</div><div class="kpi-value text-ok">${DS.fmtINR(S.got || 0)}</div></div>` +
      `<div><div class="muted">${esc(T("sold_exp"))}</div><div class="kpi-value text-pri">${DS.fmtINR(S.saved || 0)}</div></div>` +
      `</div></div>`;

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("dash_title"))}</h1><p class="page-sub">${esc(S.settings.shopName)} · ${esc(new Date().toLocaleDateString("en-IN", { weekday: "short", day: "2-digit", month: "short", year: "numeric" }))}</p></div>` +
      `<button class="btn btn-brand" data-act="brief">🔊 ${esc(T("hear_brief"))}</button></div>` +
      kpis +
      quick +
      expiredSec +
      `<div class="grid-2"><div>${lowSec}</div><div>${expiringSec}</div></div>` +
      askSec +
      `<div class="grid-2 mt-2">${todayTxSec}${recPaySec}</div>` +
      savedSec
    );
  }

  // ---- View: Billing ----
  function viewBill() {
    const cats = ["ALL", ...new Set(S.items.map((i) => i.category || "General"))];
    const q = ui.billSearch.trim().toLowerCase();
    const filtered = S.items.filter((i) => {
      if (ui.billCat !== "ALL" && (i.category || "General") !== ui.billCat) return false;
      if (!q) return true;
      return i.n.toLowerCase().includes(q) || (i.barcode && i.barcode.toLowerCase().includes(q)) || (i.category && i.category.toLowerCase().includes(q));
    });

    const totals = cartTotals();

    const prodTiles = filtered.length
      ? `<div class="product-grid">` +
        filtered
          .map((i) => {
            const inCart = ui.cart[i.id] || 0;
            const expired = ST.isExpired(i);
            const out = i.q <= 0;
            const soon = ST.isExpiringSoon(i);
            return (
              `<div class="prod-tile ${inCart ? "in-cart" : ""} ${expired ? "expired" : ""} ${out ? "out" : ""}" data-act="cart-inc" data-val="${esc(i.id)}">` +
              `<div><div class="prod-name">${esc(i.n)}</div>` +
              `<div class="muted">${esc(i.category || "General")} · ${ST.round2(i.q - inCart)} ${esc(T("left"))}</div>` +
              (expired ? `<span class="badge badge-bad mt-1">Expired (${esc(i.e)})</span>` : soon ? `<span class="badge badge-accent mt-1">Exp ${ST.daysLeft(i)}d</span>` : "") +
              `</div>` +
              `<div class="prod-qty-bar"><span class="prod-price">${DS.fmtINRDec(i.p)}</span>` +
              (inCart > 0
                ? `<div class="qty-ctrl" data-stop="1"><button type="button" data-act="cart-dec" data-val="${esc(i.id)}" aria-label="Decrease">−</button><span>${inCart}</span><button type="button" data-act="cart-inc" data-val="${esc(i.id)}" aria-label="Increase">+</button></div>`
                : expired || out
                ? `<span class="badge badge-mute">${expired ? "Blocked" : "Out"}</span>`
                : `<span class="badge badge-pri">+ Add</span>`) +
              `</div></div>`
            );
          })
          .join("") +
        `</div>`
      : `<div class="empty-state"><strong>No matching products</strong>Try another search or add new stock in the Stock tab.</div>`;

    const custOptions =
      `<option value="">— ${esc(T("select_cust"))} —</option>` +
      S.customers
        .slice()
        .sort((a, b) => a.n.localeCompare(b.n))
        .map((c) => `<option value="${esc(c.id)}" ${ui.billCustomerId === c.id ? "selected" : ""}>${esc(c.n)}${c.balance > 0 ? ` (Due: ${DS.fmtINR(c.balance)})` : ""}</option>`)
        .join("");

    const cartPanel =
      `<div class="card cart-panel" id="cart-panel">` +
      `<div class="card-row-nowrap mb-1"><h3 class="card-title mb-0">Current Bill</h3>${totals.count ? `<button class="btn btn-sm btn-soft" data-act="cart-clear">${esc(T("clear"))}</button>` : ""}</div>` +
      (totals.lines.length
        ? totals.lines
            .map(
              (l) =>
                `<div class="cart-line"><div class="flex-1"><b>${esc(l.it.n)}</b><div class="muted">${DS.fmtINRDec(l.it.p)} each</div></div>` +
                `<div class="qty-ctrl"><button type="button" data-act="cart-dec" data-val="${esc(l.it.id)}">−</button><span>${l.qty}</span><button type="button" data-act="cart-inc" data-val="${esc(l.it.id)}">+</button></div>` +
                `<b style="min-width:64px;text-align:right;">${DS.fmtINRDec(l.qty * l.it.p)}</b></div>`
            )
            .join("") +
          `<div class="field mt-2"><label>${esc(T("discount"))}</label>` +
          `<div style="display:flex;gap:6px;">` +
          `<input class="input input-sm" type="number" min="0" step="any" id="bill-disc-val" value="${esc(ui.billDiscountInput)}" placeholder="0">` +
          `<select class="select input-sm" style="width:92px;" id="bill-disc-type"><option value="flat" ${ui.billDiscountType === "flat" ? "selected" : ""}>₹</option><option value="percent" ${ui.billDiscountType === "percent" ? "selected" : ""}>%</option></select>` +
          `</div></div>` +
          `<div class="mt-1">` +
          `<div class="cart-summary-row"><span>${esc(T("subtotal"))}</span><span>${DS.fmtINRDec(totals.subtotal)}</span></div>` +
          (totals.discount > 0 ? `<div class="cart-summary-row text-ok"><span>${esc(T("discount"))}</span><span>−${DS.fmtINRDec(totals.discount)}</span></div>` : "") +
          `<div class="cart-total-row"><span>${esc(T("total"))}</span><span>${DS.fmtINRDec(totals.total)}</span></div>` +
          `</div>` +
          `<div class="field mt-2"><label>Customer</label>` +
          `<div style="display:flex;gap:6px;"><select class="select input-sm" id="bill-cust">${custOptions}</select><button class="btn btn-sm btn-soft" data-act="open-cust-modal" data-from="bill">+</button></div></div>` +
          `<div class="grid-2 mt-1">` +
          `<button class="btn btn-lg" ${ui.billSubmitting ? "disabled" : ""} data-act="checkout" data-val="cash">${esc(T("cash_pay"))}</button>` +
          `<button class="btn btn-lg btn-accent" ${ui.billSubmitting ? "disabled" : ""} data-act="checkout" data-val="credit">${esc(T("udhaar_pay"))}</button>` +
          `</div>`
        : `<div class="empty-state"><strong>Empty cart</strong>${esc(T("cart_empty"))}</div>`) +
      `</div>`;

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("bill_title"))}</h1><p class="page-sub">Search, tap items, apply discount, and generate printable receipt</p></div>` +
      `<button class="btn btn-outline" data-act="scan-barcode" data-val="bill">📷 ${esc(T("scan_barcode"))}</button></div>` +
      `<div class="toolbar"><input class="input search-box" id="bill-search" value="${esc(ui.billSearch)}" placeholder="${esc(T("bill_search"))}"></div>` +
      `<div class="chip-row">${cats.map((c) => `<button class="chip ${ui.billCat === c ? "on" : ""}" data-act="bill-cat" data-val="${esc(c)}">${esc(c === "ALL" ? T("all") : c)}</button>`).join("")}</div>` +
      `<div class="bill-layout"><div>${prodTiles}</div><div>${cartPanel}</div></div>`
    );
  }

  // ---- View: Inventory / Stock ----
  function viewStock() {
    const subTabs =
      `<div class="subtabs">` +
      `<button class="subtab ${ui.stockSub === "list" ? "on" : ""}" data-act="stock-sub" data-val="list">Products (${S.items.length})</button>` +
      `<button class="subtab ${ui.stockSub === "history" ? "on" : ""}" data-act="stock-sub" data-val="history">${esc(T("stock_hist"))} (${S.stockLog.length})</button>` +
      `</div>`;

    if (ui.stockSub === "history") {
      const hist = S.stockLog.slice(0, 100);
      return (
        `<div class="page-head"><div><h1 class="page-title">${esc(T("stock_title"))}</h1><p class="page-sub">Track every stock addition, sale, edit, and removal</p></div></div>` +
        subTabs +
        (hist.length
          ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Product</th><th>Type</th><th class="num">Change</th><th class="num">Balance</th><th>Note</th></tr></thead><tbody>` +
            hist
              .map(
                (h) =>
                  `<tr><td class="nowrap">${fmtDateTime(h.t)}</td><td><b>${esc(h.itemName)}</b></td><td><span class="badge ${h.type === "sale" ? "badge-pri" : h.type === "delete" ? "badge-bad" : "badge-ok"}">${esc(h.type)}</span></td>` +
                  `<td class="num ${h.delta < 0 ? "text-bad" : "text-ok"}"><b>${h.delta > 0 ? "+" : ""}${h.delta}</b></td>` +
                  `<td class="num">${h.balanceAfter}</td><td class="muted">${esc(h.note)}</td></tr>`
              )
              .join("") +
            `</tbody></table></div>`
          : `<div class="empty-state"><strong>No stock history yet</strong>Adjustments and sales will appear here automatically.</div>`)
      );
    }

    const cats = ["ALL", ...new Set([...DS.CATEGORIES, ...S.items.map((i) => i.category || "General")])];
    const q = ui.stockSearch.trim().toLowerCase();
    const list = S.items.filter((i) => {
      if (ui.stockCat !== "ALL" && (i.category || "General") !== ui.stockCat) return false;
      if (ui.stockFilter === "LOW" && !ST.isLowStock(S, i)) return false;
      if (ui.stockFilter === "EXPIRING" && !ST.isExpiringSoon(i)) return false;
      if (ui.stockFilter === "EXPIRED" && !ST.isExpired(i)) return false;
      if (!q) return true;
      return i.n.toLowerCase().includes(q) || (i.barcode && i.barcode.toLowerCase().includes(q)) || (i.category && i.category.toLowerCase().includes(q));
    });

    const editItem = ui.editingItemId ? ST.findItem(S, ui.editingItemId) : null;
    const catOpts = DS.CATEGORIES.map(
      (c) => `<option value="${esc(c)}" ${editItem && editItem.category === c ? "selected" : ""}>${esc(c)}</option>`
    ).join("");

    const form =
      `<div class="card" id="stock-form-card">` +
      `<div class="card-row-nowrap mb-1"><h3 class="card-title mb-0">${editItem ? esc(T("edit_product")) + ": " + esc(editItem.n) : esc(T("add_product"))}</h3>` +
      `<button class="btn btn-sm btn-outline" data-act="scan-barcode" data-val="stock">📷 ${esc(T("scan_barcode"))}</button></div>` +
      `<form id="stock-form" class="form-grid form-grid-3">` +
      `<div class="field"><label>Product Name *</label><input class="input" id="st-name" value="${esc(editItem ? editItem.n : "")}" placeholder="e.g. Atta 5kg" required></div>` +
      `<div class="field"><label>Category</label><select class="select" id="st-cat">${catOpts}</select></div>` +
      `<div class="field"><label>Barcode (optional)</label><input class="input" id="st-barcode" value="${esc(editItem ? editItem.barcode : "")}" placeholder="EAN / UPC"></div>` +
      `<div class="field"><label>${editItem ? "Available Qty *" : "Quantity Arrived *"}</label><input class="input" type="number" step="any" min="0" id="st-qty" value="${editItem ? editItem.q : ""}" placeholder="0" required></div>` +
      `<div class="field"><label>Purchase Price ₹ (optional)</label><input class="input" type="number" step="any" min="0" id="st-cost" value="${editItem && editItem.cost !== null ? editItem.cost : ""}" placeholder="Used for profit report"></div>` +
      `<div class="field"><label>Selling Price ₹ *</label><input class="input" type="number" step="any" min="0.01" id="st-price" value="${editItem ? editItem.p : ""}" placeholder="e.g. 260" required></div>` +
      `<div class="field"><label>Min Stock Alert Threshold</label><input class="input" type="number" step="1" min="0" id="st-min" value="${editItem ? editItem.minQty : S.settings.defaultMinQty}" placeholder="4"></div>` +
      `<div class="field"><label>Expiry Date (optional)</label><input class="input" type="date" id="st-exp" value="${esc(editItem ? editItem.e : "")}"></div>` +
      `<div class="field" style="display:flex;align-items:flex-end;gap:8px;">` +
      `<button type="submit" class="btn flex-1">${editItem ? esc(T("save")) : esc(T("add"))}</button>` +
      (editItem ? `<button type="button" class="btn btn-soft" data-act="cancel-edit-item">${esc(T("cancel"))}</button>` : "") +
      `</div></form></div>`;

    const filters =
      `<div class="toolbar">` +
      `<input class="input search-box" id="stock-search" value="${esc(ui.stockSearch)}" placeholder="Search product, category or barcode…">` +
      `<select class="select" style="width:auto;min-width:150px;" id="stock-cat-filter">${cats.map((c) => `<option value="${esc(c)}" ${ui.stockCat === c ? "selected" : ""}>${esc(c === "ALL" ? "All Categories" : c)}</option>`).join("")}</select>` +
      `<button class="btn btn-sm btn-soft" data-act="export-csv" data-val="inventory">Export CSV</button>` +
      `</div>` +
      `<div class="chip-row">` +
      [["ALL", "All"], ["LOW", "Low Stock"], ["EXPIRING", "Expiring Soon"], ["EXPIRED", "Expired"]]
        .map(([k, lbl]) => `<button class="chip ${ui.stockFilter === k ? "on" : ""}" data-act="stock-filter" data-val="${k}">${lbl}</button>`)
        .join("") +
      `</div>`;

    const rows = list.length
      ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Product</th><th>Category</th><th class="num">Qty / Min</th><th class="num">Cost</th><th class="num">Price</th><th>Expiry</th><th>Status</th><th>Actions</th></tr></thead><tbody>` +
        list
          .map((i) => {
            const expired = ST.isExpired(i);
            const soon = ST.isExpiringSoon(i);
            const low = ST.isLowStock(S, i);
            const status = expired
              ? `<span class="badge badge-bad">Expired</span>`
              : soon
              ? `<span class="badge badge-accent">Exp ${ST.daysLeft(i)}d</span>`
              : low
              ? `<span class="badge badge-brand">Low Stock</span>`
              : `<span class="badge badge-ok">OK</span>`;
            return (
              `<tr><td><b>${esc(i.n)}</b>${i.barcode ? `<div class="muted">${esc(i.barcode)}</div>` : ""}</td>` +
              `<td>${esc(i.category || "General")}</td>` +
              `<td class="num ${low ? "text-bad fw-700" : ""}">${i.q} <span class="muted">/ ${i.minQty}</span></td>` +
              `<td class="num">${i.cost !== null ? DS.fmtINRDec(i.cost) : '<span class="muted">—</span>'}</td>` +
              `<td class="num"><b>${DS.fmtINRDec(i.p)}</b></td>` +
              `<td class="nowrap">${i.e ? esc(i.e) : '<span class="muted">—</span>'}</td>` +
              `<td>${status}</td>` +
              `<td class="nowrap"><button class="btn btn-sm btn-soft" data-act="edit-item" data-val="${esc(i.id)}">${esc(T("edit"))}</button> <button class="btn btn-sm btn-danger" data-act="del-item" data-val="${esc(i.id)}">${esc(T("del"))}</button></td></tr>`
            );
          })
          .join("") +
        `</tbody></table></div>`
      : `<div class="empty-state"><strong>No products match</strong>Adjust your filters or add a new product above.</div>`;

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("stock_title"))}</h1><p class="page-sub">Configurable low-stock alerts, purchase prices, expiry tracking & categories</p></div></div>` +
      subTabs +
      form +
      filters +
      rows
    );
  }

  // ---- View: Udhaar & Customers ----
  function viewDue() {
    const pendingTotal = ST.round2(S.customers.reduce((s, c) => s + c.balance, 0));
    const pendingList = S.customers.filter((c) => c.balance > 0.004);
    const over14Count = pendingList.filter((c) => ST.dueAge(c.oldestPendingAt || c.createdAt) > 14).length;

    const header =
      `<div class="page-head"><div><h1 class="page-title">${esc(T("due_title"))}</h1><p class="page-sub">Total Pending: <b class="text-accent">${DS.fmtINR(pendingTotal)}</b> · ${pendingList.length} pending customer(s)${over14Count ? ` · <span class="text-bad">${over14Count} overdue &gt;14d</span>` : ""}</p></div>` +
      `<div class="btn-group">` +
      `<button class="btn btn-sm" data-act="open-cust-modal">+ ${esc(T("add_cust"))}</button>` +
      `<button class="btn btn-sm btn-accent" data-act="open-udhaar-modal">+ ${esc(T("add_udhaar"))}</button>` +
      (pendingList.length ? `<button class="btn btn-sm btn-wa" data-act="start-wa-queue">${esc(T("remind_all"))}</button>` : "") +
      `</div></div>`;

    const subTabs =
      `<div class="subtabs">` +
      `<button class="subtab ${ui.dueSub === "customers" ? "on" : ""}" data-act="due-sub" data-val="customers">Customers (${S.customers.length})</button>` +
      `<button class="subtab ${ui.dueSub === "ledger" ? "on" : ""}" data-act="due-sub" data-val="ledger">Full ${esc(T("ledger"))} (${S.ledger.length})</button>` +
      `</div>`;

    if (ui.dueSub === "ledger") {
      const q = ui.dueSearch.trim().toLowerCase();
      const entries = S.ledger.filter((l) => !q || l.customerName.toLowerCase().includes(q) || l.note.toLowerCase().includes(q) || l.billNo.toLowerCase().includes(q));
      return (
        header +
        subTabs +
        `<div class="toolbar"><input class="input search-box" id="due-search" value="${esc(ui.dueSearch)}" placeholder="Search customer, note, or bill no…"><button class="btn btn-sm btn-soft" data-act="export-csv" data-val="ledger">Export CSV</button></div>` +
        (entries.length
          ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Customer</th><th>Description</th><th class="num">Added (+)</th><th class="num">Paid (−)</th><th class="num">Balance</th></tr></thead><tbody>` +
            entries
              .slice(0, 200)
              .map(
                (l) =>
                  `<tr><td class="nowrap">${fmtDateTime(l.t)}</td><td><b>${esc(l.customerName)}</b></td><td>${esc(l.note)}${l.billNo ? ` <span class="badge badge-mute">${esc(l.billNo)}</span>` : ""}</td>` +
                  `<td class="num text-bad">${l.added > 0 ? DS.fmtINR(l.added) : "—"}</td>` +
                  `<td class="num text-ok">${l.paid > 0 ? DS.fmtINR(l.paid) : "—"}</td>` +
                  `<td class="num"><b>${DS.fmtINR(l.balance)}</b></td></tr>`
              )
              .join("") +
            `</tbody></table></div>`
          : `<div class="empty-state"><strong>No ledger entries</strong>Credit sales and customer payments will appear here.</div>`)
      );
    }

    const q = ui.dueSearch.trim().toLowerCase();
    const filtered = S.customers
      .filter((c) => {
        const age = c.balance > 0 ? ST.dueAge(c.oldestPendingAt || c.createdAt) : 0;
        if (ui.dueFilter === "PENDING" && c.balance <= 0.004) return false;
        if (ui.dueFilter === "OVER7" && !(c.balance > 0.004 && age > 7)) return false;
        if (ui.dueFilter === "OVER14" && !(c.balance > 0.004 && age > 14)) return false;
        if (ui.dueFilter === "SETTLED" && c.balance > 0.004) return false;
        if (!q) return true;
        return c.n.toLowerCase().includes(q) || (c.phone && c.phone.includes(q.replace(/\D/g, "")));
      })
      .sort((a, b) => b.balance - a.balance || (a.oldestPendingAt || 0) - (b.oldestPendingAt || 0));

    const controls =
      `<div class="toolbar"><input class="input search-box" id="due-search" value="${esc(ui.dueSearch)}" placeholder="Search customer name or phone…"><button class="btn btn-sm btn-soft" data-act="export-csv" data-val="customers">Export CSV</button></div>` +
      `<div class="chip-row">` +
      [["ALL", "All"], ["PENDING", "Pending"], ["OVER7", "Overdue >7d"], ["OVER14", "Overdue >14d"], ["SETTLED", "Settled"]]
        .map(([k, lbl]) => `<button class="chip ${ui.dueFilter === k ? "on" : ""}" data-act="due-filter" data-val="${k}">${lbl}</button>`)
        .join("") +
      `</div>`;

    const cards = filtered.length
      ? filtered
          .map((c) => {
            const age = c.balance > 0 ? ST.dueAge(c.oldestPendingAt || c.createdAt) : 0;
            const phoneStr = ST.formatPhoneDisplay(c.phone);
            const remindedStr = c.lastRemindedAt ? `WhatsApp opened ${fmtDateTime(c.lastRemindedAt)}` : "";
            return (
              `<div class="card ${c.balance > 0 && age > 14 ? "card-bad" : ""}">` +
              `<div class="card-row">` +
              `<div class="flex-1">` +
              `<div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap;">` +
              `<b style="font-size:17px;">${esc(c.n)}</b>` +
              (c.balance > 0 ? `<span class="badge ${age > 14 ? "badge-bad" : "badge-accent"}">${age} ${esc(T("days"))} pending</span>` : `<span class="badge badge-ok">Settled</span>`) +
              `</div>` +
              `<div class="muted">${phoneStr ? "📞 " + esc(phoneStr) : "No phone number added"}${remindedStr ? " · " + esc(remindedStr) : ""}</div>` +
              `<div class="small mt-1">Borrowed: <b>${DS.fmtINR(c.totalBorrowed)}</b> · Paid: <b class="text-ok">${DS.fmtINR(c.totalPaid)}</b> · Remaining: <b class="${c.balance > 0 ? "text-bad" : "text-ok"}">${DS.fmtINR(c.balance)}</b></div>` +
              `</div>` +
              `<div class="btn-group">` +
              (c.balance > 0
                ? `<button class="btn btn-sm btn-wa" data-act="wa-remind" data-val="${esc(c.id)}">WhatsApp</button>` +
                  `<button class="btn btn-sm" data-act="open-pay-modal" data-val="${esc(c.id)}">${esc(T("receive_pay"))}</button>`
                : "") +
              `<button class="btn btn-sm btn-soft" data-act="view-ledger" data-val="${esc(c.id)}">${esc(T("ledger"))}</button>` +
              `<button class="btn btn-sm btn-soft" data-act="edit-cust" data-val="${esc(c.id)}">${esc(T("edit"))}</button>` +
              (c.balance <= 0.004 ? `<button class="btn btn-sm btn-danger" data-act="del-cust" data-val="${esc(c.id)}">${esc(T("del"))}</button>` : "") +
              `</div></div></div>`
            );
          })
          .join("")
      : `<div class="empty-state"><strong>No customers found</strong>Add a customer or change your search/filter.</div>`;

    const waNotice =
      `<div class="card card-brand small"><b>WhatsApp Reminder Status:</b> Click-to-chat mode is active (opens official <code>wa.me</code> links for manual review and sending — never marks messages as delivered automatically). Future automated sending requires the official WhatsApp Business Cloud API, a secure backend, approved templates, and customer consent.</div>`;

    return header + subTabs + controls + cards + waNotice;
  }

  // ---- View: Business Reports ----
  function viewReports() {
    const r = ST.getReports(S, ui.reportRange);
    const chartData = ui.reportChart === "daily" ? r.daily : ui.reportChart === "weekly" ? r.weekly : r.monthly;

    const rangeBtns = [7, 30, 90, 365]
      .map((d) => `<button class="chip ${ui.reportRange === d ? "on" : ""}" data-act="rep-range" data-val="${d}">Last ${d === 365 ? "1 Year" : d + " Days"}</button>`)
      .join("");

    const kpis =
      `<div class="kpi-grid">` +
      `<div class="kpi kpi-brand"><div class="kpi-label">Today / This Week / Month</div><div class="kpi-value">${DS.fmtINR(r.todayTotal)}</div><div class="kpi-foot">Wk: ${DS.fmtINR(r.weekTotal)} · Mo: ${DS.fmtINR(r.monthTotal)}</div></div>` +
      `<div class="kpi kpi-pri"><div class="kpi-label">Sales Revenue (${r.rangeDays}d)</div><div class="kpi-value">${DS.fmtINR(r.totalRevenue)}</div><div class="kpi-foot">Cash: ${DS.fmtINR(r.cashSales)} · Credit: ${DS.fmtINR(r.creditSales)}</div></div>` +
      `<div class="kpi kpi-ok"><div class="kpi-label">Payments Collected (${r.rangeDays}d)</div><div class="kpi-value">${DS.fmtINR(r.paymentsCollected)}</div><div class="kpi-foot">Pending udhaar: ${DS.fmtINR(r.outstandingUdhaar)}</div></div>` +
      `<div class="kpi ${r.estimatedProfit !== null ? "kpi-ok" : "kpi-accent"}"><div class="kpi-label">Profit (cost-tracked only)</div><div class="kpi-value">${r.estimatedProfit !== null ? DS.fmtINR(r.estimatedProfit) : "—"}</div><div class="kpi-foot">${r.costTrackedLines > 0 ? `On ${DS.fmtINR(r.costTrackedRevenue)} revenue (${r.missingCostLines} lines missing cost)` : "Add purchase prices in Stock to track profit"}</div></div>` +
      `</div>`;

    const chartCard =
      `<div class="card"><div class="card-row mb-1"><h3 class="card-title mb-0">Sales Trend</h3>` +
      `<div class="btn-group">` +
      [["daily", "Daily (7d)"], ["weekly", "Weekly (4w)"], ["monthly", "Monthly (6m)"]]
        .map(([k, lbl]) => `<button class="btn btn-sm ${ui.reportChart === k ? "" : "btn-soft"}" data-act="rep-chart" data-val="${k}">${lbl}</button>`)
        .join("") +
      `</div></div>` +
      `<div class="chart-wrap">${DS.charts.barChart(chartData, { ariaLabel: "Sales trend chart" })}</div>` +
      `</div>`;

    const splitCard =
      `<div class="card"><h3 class="card-title">Cash vs Credit Sales (${r.rangeDays}d)</h3>` +
      DS.charts.splitBarChart([
        { label: "Cash Sales", value: r.cashSales, color: "#4073B6" },
        { label: "Credit (Udhaar) Sales", value: r.creditSales, color: "#E87F24" }
      ]) +
      `</div>`;

    const profitNote =
      `<div class="card card-brand small"><b>Important — Revenue vs Profit:</b> Sales revenue (${DS.fmtINR(r.totalRevenue)}) is NOT profit. Profit is computed strictly from items where you entered a purchase price (${r.costTrackedLines} sold line(s) tracked; ${r.missingCostLines} missing purchase cost).</div>`;

    const topTable =
      `<div class="card"><h3 class="card-title">Most Sold Products (${r.rangeDays}d)</h3>` +
      (r.topProducts.length
        ? `<div class="table-wrap"><table class="tbl" style="min-width:300px;"><thead><tr><th>Product</th><th class="num">Qty</th><th class="num">Revenue</th></tr></thead><tbody>` +
          r.topProducts.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td class="num">${p.qty}</td><td class="num">${DS.fmtINR(p.revenue)}</td></tr>`).join("") +
          `</tbody></table></div>`
        : `<div class="muted">No sales in this period yet.</div>`) +
      `</div>`;

    const lowTable =
      `<div class="card"><h3 class="card-title">Low-Performing Products (${r.rangeDays}d)</h3>` +
      (r.lowProducts.length
        ? `<div class="table-wrap"><table class="tbl" style="min-width:300px;"><thead><tr><th>Product</th><th class="num">Qty Sold</th><th class="num">Stock Left</th></tr></thead><tbody>` +
          r.lowProducts.map((p) => `<tr><td><b>${esc(p.name)}</b></td><td class="num">${p.qty}</td><td class="num">${p.stock}</td></tr>`).join("") +
          `</tbody></table></div>`
        : `<div class="muted">No products in inventory yet.</div>`) +
      `</div>`;

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("rep_title"))}</h1><p class="page-sub">All figures calculated directly from recorded sales, bills, and ledger entries</p></div>` +
      `<button class="btn btn-sm btn-soft" data-act="export-csv" data-val="sales">Export Sales CSV</button></div>` +
      `<div class="chip-row">${rangeBtns}</div>` +
      kpis +
      chartCard +
      splitCard +
      profitNote +
      `<div class="grid-2">${topTable}${lowTable}</div>`
    );
  }

  // ---- View: Sahayak AI ----
  function viewAI() {
    const h = ui.aiHealth || AI.getLastHealth();
    let statusCard = "";
    if (h && h.mode === "claude_host") {
      statusCard = `<div class="card card-brand small"><div class="card-row-nowrap"><div><b>AI Connected (Claude Host):</b> All 6 tools active. Financial & stock changes always require your confirmation.</div><button class="btn btn-sm btn-soft" data-act="ai-check-health">Refresh</button></div></div>`;
    } else if (h && h.mode === "backend_ready") {
      statusCard = `<div class="card card-brand small"><div class="card-row-nowrap"><div><b>AI Connected (${esc(h.provider.toUpperCase())}${h.model ? " · " + esc(h.model) : ""}):</b> Secure backend proxy active at <code>${esc(h.endpoint)}</code>. Customer phone numbers stay private in your browser.</div><button class="btn btn-sm btn-soft" data-act="ai-check-health">Refresh</button></div></div>`;
    } else if (h && h.mode === "backend_no_key") {
      statusCard = `<div class="card card-warn"><div class="card-row"><div><b>AI Backend Running — API Key Missing</b><div class="muted mt-1">Server at <code>${esc(h.endpoint)}</code> needs <code>${h.provider === "claude" ? "ANTHROPIC_API_KEY" : "GEMINI_API_KEY"}</code> in <code>server/.env</code>. No fake AI responses are shown. All non-AI features work offline.</div></div><button class="btn btn-sm btn-soft" data-act="ai-check-health">Check Again</button></div></div>`;
    } else {
      const tried = (h && h.endpoint) || AI.resolveEndpoint(S);
      statusCard = `<div class="card card-warn"><div class="card-row"><div><b>${esc(T("ai_unavail"))}</b><div class="muted mt-1">No active Claude host or backend proxy found at <code>${esc(tried)}</code>. To enable real AI (Gemini/Claude) and notebook photo reading, start <code>server/</code> (<code>npm start</code>) with your key in <code>server/.env</code>. Billing, Stock, Udhaar, WhatsApp, and Reports all work offline right now.</div></div><button class="btn btn-sm btn-soft" data-act="ai-check-health">Check Connection</button></div></div>`;
    }

    const authCard = h && h.requiresAuth
      ? `<div class="card card-tight"><div class="field mb-0"><label>Backend Access Token (session only, not stored)</label><input class="input input-sm" type="password" id="ai-access-token" value="${esc(ui.aiAccessToken)}" placeholder="Bearer token"></div></div>`
      : "";

    const pendingHtml = ui.aiPendingActions.length
      ? `<div class="card card-brand">` +
        `<div class="card-row-nowrap mb-1"><h3 class="card-title mb-0">Confirm Proposed Actions (${ui.aiPendingActions.length})</h3><span class="badge badge-accent">Approval Required</span></div>` +
        `<div class="muted mb-1">Review carefully before saving. Nothing has been changed yet.</div>` +
        ui.aiPendingActions
          .map(
            (a) =>
              `<div class="card card-tight ${a.warnings && a.warnings.length ? "card-bad" : ""}">` +
              `<label style="display:flex;gap:10px;align-items:flex-start;cursor:pointer;">` +
              `<input type="checkbox" data-act="ai-toggle-action" data-val="${esc(a.id)}" ${a.selected ? "checked" : ""} style="margin-top:4px;">` +
              `<div class="flex-1"><b>${esc(a.summary)}</b><div class="small">${esc(a.details)}</div>` +
              (a.warnings && a.warnings.length
                ? a.warnings.map((w) => `<div class="small text-bad">⚠ ${esc(w)}</div>`).join("")
                : "") +
              `</div></label></div>`
          )
          .join("") +
        `<div class="btn-group mt-1">` +
        `<button class="btn" data-act="ai-approve-actions" data-val="selected">Approve Selected</button>` +
        `<button class="btn btn-brand" data-act="ai-approve-actions" data-val="all">Approve All</button>` +
        `<button class="btn btn-soft" data-act="ai-reject-actions">Reject All</button>` +
        `</div></div>`
      : "";

    const draftsHtml = ui.aiDrafts
      .map((d, idx) => {
        const matched = resolveDraftRecipient(d);
        const info = matched && matched.phone
          ? `<div class="small text-ok mt-1">Matched local phone for ${esc(matched.name)}: <b>${esc(ST.formatPhoneDisplay(matched.phone))}</b> (kept local, never sent to AI)</div>`
          : d.recipientName
          ? `<div class="small muted mt-1">Recipient: ${esc(d.recipientName)} (no phone saved locally — pick in WhatsApp)</div>`
          : "";
        return (
          `<div class="card card-tight"><div class="card-row"><div class="flex-1"><b>${esc(d.label)}</b><div class="msg-preview mt-1 mb-0">${esc(d.message)}</div>${info}</div>` +
          `<button class="btn btn-sm btn-wa" data-act="ai-send-draft" data-val="${idx}">Review & Open WhatsApp</button></div></div>`
        );
      })
      .join("");

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("ai_title"))}</h1><p class="page-sub">Hindi, Hinglish, or English tasks + notebook photo support (with confirmation gate)</p></div></div>` +
      statusCard +
      authCard +
      `<div class="card">` +
      `<div class="field"><label>What should I do?</label><textarea class="textarea" id="ai-task" rows="3" placeholder="Example: Sunita ne 2 Maggi aur 1 Bread udhaar liya">${esc(ui.aiTaskText)}</textarea></div>` +
      `<div class="field"><label>Optional: Notebook photo (vision-enabled model)</label><input class="input" id="ai-photo" type="file" accept="image/*">` +
      (ui.aiPhotoUrl ? `<img class="photo-preview" src="${esc(ui.aiPhotoUrl)}" alt="Selected notebook photo"><button class="btn btn-sm btn-soft" data-act="ai-clear-photo">Remove photo</button>` : "") +
      `</div>` +
      `<div class="btn-group">` +
      `<button class="btn btn-lg" ${ui.aiBusy ? "disabled" : ""} data-act="ai-run">${ui.aiBusy ? "Working…" : esc(T("ai_do"))}</button>` +
      `<button class="btn btn-soft" data-act="ai-prompt" data-val="Check my shop. Tell me the 3 most urgent actions for today. Do not change any records.">Check my shop</button>` +
      `<button class="btn btn-soft" data-act="ai-prompt" data-val="Analyze my recorded sales and inventory. Give short business insights and stock recommendations (note revenue vs profit clearly). Do not change any records.">Business insights</button>` +
      `<button class="btn btn-soft" data-act="ai-prompt" data-val="Make an order list with quantities based on low stock and 7-day sales. Do not change any records.">What should I order?</button>` +
      `<button class="btn btn-soft" data-act="ai-prompt" data-val="Today is ${esc(ST.todayStr())}. Suggest what an Indian kirana shop could stock more of for coming festivals and season. Say these are suggestions, not predictions. Do not change records.">Festival & season tips</button>` +
      `</div></div>` +
      pendingHtml +
      (ui.aiLog.length ? `<div class="card"><h3 class="card-title">Activity Log</h3>${ui.aiLog.map((l) => `<div class="small mb-1">${esc(l)}</div>`).join("")}</div>` : "") +
      (ui.aiReply
        ? `<div class="card"><div class="card-row-nowrap mb-1"><h3 class="card-title mb-0">Assistant Reply</h3><button class="btn btn-sm btn-soft" data-act="ai-speak">🔊 Read Aloud</button></div><div style="white-space:pre-wrap;">${esc(ui.aiReply)}</div>` +
          (ui.aiBefore && !ui.aiBusy && ui.aiBefore !== JSON.stringify(S)
            ? `<button class="btn btn-sm btn-danger mt-2" data-act="ai-undo">${esc(T("ai_undo"))}</button>`
            : "") +
          `</div>`
        : "") +
      draftsHtml
    );
  }

  // ---- View: More (Suppliers, Backup/Export, Settings) ----
  function viewMore() {
    const subTabs =
      `<div class="subtabs">` +
      `<button class="subtab ${ui.moreSub === "suppliers" ? "on" : ""}" data-act="more-sub" data-val="suppliers">Suppliers & Purchases</button>` +
      `<button class="subtab ${ui.moreSub === "backup" ? "on" : ""}" data-act="more-sub" data-val="backup">Backup & Export</button>` +
      `<button class="subtab ${ui.moreSub === "settings" ? "on" : ""}" data-act="more-sub" data-val="settings">Shop Settings</button>` +
      `</div>`;

    let body = "";

    if (ui.moreSub === "suppliers") {
      const supOpts = `<option value="">General Supplier</option>` + S.suppliers.map((s) => `<option value="${esc(s.id)}">${esc(s.n)}</option>`).join("");
      body =
        `<div class="grid-2">` +
        `<div class="card"><div class="card-row-nowrap mb-1"><h3 class="card-title mb-0">Suppliers (${S.suppliers.length})</h3><div class="btn-group"><button class="btn btn-sm" data-act="open-sup-modal">+ Add</button><button class="btn btn-sm btn-wa" data-act="open-supplier-order">Order on WhatsApp</button></div></div>` +
        (S.suppliers.length
          ? S.suppliers
              .map(
                (s) =>
                  `<div class="cart-line"><div class="flex-1"><b>${esc(s.n)}</b><div class="muted">${s.phone ? esc(ST.formatPhoneDisplay(s.phone)) : "No phone"}${s.categories ? " · " + esc(s.categories) : ""}</div></div>` +
                  `<div class="btn-group"><button class="btn btn-sm btn-soft" data-act="edit-sup" data-val="${esc(s.id)}">Edit</button><button class="btn btn-sm btn-danger" data-act="del-sup" data-val="${esc(s.id)}">Del</button></div></div>`
              )
              .join("")
          : `<div class="muted">No suppliers added yet.</div>`) +
        `</div>` +
        `<div class="card"><h3 class="card-title">Log Purchase (adds stock & cost)</h3>` +
        `<form id="purchase-form">` +
        `<div class="field"><label>Supplier</label><select class="select" id="pu-sup">${supOpts}</select></div>` +
        `<div class="form-grid form-grid-2">` +
        `<div class="field"><label>Product Name *</label><input class="input" id="pu-item" list="item-datalist" required placeholder="e.g. Maggi"></div>` +
        `<div class="field"><label>Quantity *</label><input class="input" type="number" step="any" min="0.01" id="pu-qty" required placeholder="10"></div>` +
        `<div class="field"><label>Unit Cost ₹ *</label><input class="input" type="number" step="any" min="0.01" id="pu-cost" required placeholder="11"></div>` +
        `<div class="field"><label>Selling Price ₹ (optional)</label><input class="input" type="number" step="any" min="0.01" id="pu-sell" placeholder="Keep existing"></div>` +
        `<div class="field"><label>Expiry Date (optional)</label><input class="input" type="date" id="pu-exp"></div>` +
        `<div class="field" style="display:flex;align-items:flex-end;"><button type="submit" class="btn btn-block">Record Purchase</button></div>` +
        `</div></form></div></div>` +
        `<datalist id="item-datalist">${S.items.map((i) => `<option value="${esc(i.n)}">`).join("")}</datalist>` +
        `<div class="card mt-2"><h3 class="card-title">Recent Purchase Records (${S.purchases.length})</h3>` +
        (S.purchases.length
          ? `<div class="table-wrap"><table class="tbl"><thead><tr><th>Date</th><th>Supplier</th><th>Item</th><th class="num">Qty</th><th class="num">Unit Cost</th><th class="num">Total</th></tr></thead><tbody>` +
            S.purchases
              .slice(0, 50)
              .map(
                (p) =>
                  `<tr><td class="nowrap">${fmtDateTime(p.t)}</td><td>${esc(p.supplierName)}</td><td><b>${esc(p.itemName)}</b></td><td class="num">${p.qty}</td><td class="num">${DS.fmtINRDec(p.unitCost)}</td><td class="num"><b>${DS.fmtINRDec(p.total)}</b></td></tr>`
              )
              .join("") +
            `</tbody></table></div>`
          : `<div class="muted">No purchases logged yet.</div>`) +
        `</div>`;
    } else if (ui.moreSub === "backup") {
      body =
        `<div class="grid-2">` +
        `<div class="card"><h3 class="card-title">Export Shop Data</h3>` +
        `<p class="muted mt-0">Download a complete JSON backup (recommended weekly) or CSV spreadsheets for Excel/Google Sheets.</p>` +
        `<div class="btn-group">` +
        `<button class="btn" data-act="download-json">⬇ Download Full Backup (.json)</button>` +
        `<button class="btn btn-soft" data-act="export-csv" data-val="inventory">Inventory CSV</button>` +
        `<button class="btn btn-soft" data-act="export-csv" data-val="customers">Customers CSV</button>` +
        `<button class="btn btn-soft" data-act="export-csv" data-val="sales">Sales CSV</button>` +
        `<button class="btn btn-soft" data-act="export-csv" data-val="ledger">Ledger CSV</button>` +
        `</div></div>` +
        `<div class="card"><h3 class="card-title">Restore Backup (Legacy & New Compatible)</h3>` +
        `<p class="muted mt-0">Upload a <code>.json</code> file or paste backup text. You will see a preview before anything is replaced.</p>` +
        `<div class="field"><label>Upload .json file</label><input class="input" type="file" id="bk-file" accept=".json,application/json"></div>` +
        `<div class="field"><label>Or paste JSON backup text</label><textarea class="textarea" id="bk-text" rows="4" placeholder='{"items":[...],"sales":[...],"dues":[...]}'></textarea></div>` +
        `<div class="btn-group"><button class="btn btn-soft" data-act="bk-show">Show Current JSON</button><button class="btn btn-accent" data-act="bk-preview">Preview & Restore</button></div>` +
        `</div></div>`;
    } else {
      body =
        `<div class="card"><h3 class="card-title">Shop Settings</h3>` +
        `<form id="settings-form" class="form-grid form-grid-2">` +
        `<div class="field"><label>Shop Name (shown in receipts & WhatsApp reminders)</label><input class="input" id="set-shop" value="${esc(S.settings.shopName)}" required></div>` +
        `<div class="field"><label>Shop Phone Number</label><input class="input" id="set-phone" value="${esc(S.settings.shopPhone)}" placeholder="+91 98765 43210"></div>` +
        `<div class="field"><label>UPI ID (optional, added to reminders)</label><input class="input" id="set-upi" value="${esc(S.settings.upiId)}" placeholder="shop@upi"></div>` +
        `<div class="field"><label>Default Supplier WhatsApp Phone</label><input class="input" id="set-sup-phone" value="${esc(S.settings.supplierPhone)}" placeholder="+91 98765 43210"></div>` +
        `<div class="field"><label>Default Reminder Language</label><select class="select" id="set-rem-lang"><option value="hg" ${S.settings.reminderLang === "hg" ? "selected" : ""}>Hinglish</option><option value="hi" ${S.settings.reminderLang === "hi" ? "selected" : ""}>हिंदी (Hindi)</option><option value="en" ${S.settings.reminderLang === "en" ? "selected" : ""}>English</option></select></div>` +
        `<div class="field"><label>Default Low-Stock Threshold</label><input class="input" type="number" min="0" id="set-min" value="${S.settings.defaultMinQty}"></div>` +
        `<div class="field" style="grid-column:1/-1;"><label>AI Backend Proxy URL (optional — API keys stay on the server only)</label><div style="display:flex;gap:8px;flex-wrap:wrap;"><input class="input flex-1" id="set-ai-url" value="${esc(S.settings.aiEndpoint || "")}" placeholder="Auto (http://localhost:3001 or same-origin)"><button type="button" class="btn btn-soft" data-act="ai-check-health">Test AI Connection</button></div></div>` +
        `<div class="field" style="grid-column:1/-1;"><button type="submit" class="btn">Save Settings</button></div>` +
        `</form></div>` +
        `<div class="card card-brand"><h3 class="card-title">WhatsApp Business Cloud API (Future Integration Status)</h3>` +
        `<div class="small">Current mode: <span class="badge badge-ok">Official Click-to-Chat (Active)</span></div>` +
        `<div class="small mt-1">Automated Cloud API: <span class="badge badge-mute">Not Configured (Backend Required)</span></div>` +
        `<ul class="small muted" style="margin:8px 0 0;padding-left:18px;">${WA.cloudApiAdapter.requirements.map((req) => `<li>${esc(req)}</li>`).join("")}</ul>` +
        `</div>`;
    }

    return (
      `<div class="page-head"><div><h1 class="page-title">${esc(T("more_title"))}</h1><p class="page-sub">Supplier orders, purchase costs, CSV/JSON exports, and shop preferences</p></div></div>` +
      subTabs +
      body
    );
  }

  function render() {
    renderChrome();
    const main = document.getElementById("main-content");
    const views = { home: viewHome, bill: viewBill, stock: viewStock, due: viewDue, reports: viewReports, ai: viewAI, more: viewMore };
    main.innerHTML = (views[ui.tab] || viewHome)();

    const totals = cartTotals();
    const bar = document.getElementById("mobile-bill-bar");
    if (ui.tab === "bill" && totals.count > 0) {
      bar.classList.remove("hidden");
      bar.innerHTML =
        `<div><div class="small" style="opacity:0.8;">${totals.count} item(s)</div><b style="font-size:18px;">${DS.fmtINRDec(totals.total)}</b></div>` +
        `<button class="btn btn-brand btn-sm" data-act="scroll-cart">Review & Checkout</button>`;
      main.classList.add("with-bill-bar");
    } else {
      bar.classList.add("hidden");
      main.classList.remove("with-bill-bar");
    }
  }

  // ---- Modals ----
  function openCustomerModal(customerId, fromBill) {
    const c = customerId ? ST.findCustomer(S, customerId) : null;
    openModal(
      `<div class="modal-head"><h3 class="modal-title">${c ? "Edit Customer" : "Add Customer"}</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<form id="cust-modal-form">` +
      `<input type="hidden" id="cm-id" value="${esc(c ? c.id : "")}">` +
      `<input type="hidden" id="cm-from" value="${fromBill ? "bill" : ""}">` +
      `<div class="field"><label>Customer Name *</label><input class="input" id="cm-name" value="${esc(c ? c.n : "")}" required placeholder="e.g. Ramesh"></div>` +
      `<div class="field"><label>Mobile Number (with +91 or 10 digits)</label><input class="input" id="cm-phone" value="${esc(c ? ST.formatPhoneDisplay(c.phone) : "")}" placeholder="e.g. 9876543210"></div>` +
      `<label style="display:flex;gap:8px;align-items:center;font-size:13.5px;margin-top:6px;">` +
      `<input type="checkbox" id="cm-consent" ${c && c.consentOptIn ? "checked" : ""}> Customer opted in to WhatsApp payment reminders</label>` +
      `<div class="modal-foot"><button type="button" class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button><button type="submit" class="btn">${esc(T("save"))}</button></div>` +
      `</form>`
    );
  }

  function openUdhaarModal() {
    const opts = S.customers
      .slice()
      .sort((a, b) => a.n.localeCompare(b.n))
      .map((c) => `<option value="${esc(c.n)}">${esc(c.n)}</option>`)
      .join("");
    openModal(
      `<div class="modal-head"><h3 class="modal-title">${esc(T("add_udhaar"))}</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<form id="udhaar-modal-form">` +
      `<div class="field"><label>Customer Name *</label><input class="input" id="um-name" list="cust-datalist" required placeholder="Select existing or type new name"></div>` +
      `<datalist id="cust-datalist">${opts}</datalist>` +
      `<div class="field"><label>Mobile Number (optional, for new customer)</label><input class="input" id="um-phone" placeholder="9876543210"></div>` +
      `<div class="field"><label>Amount ₹ *</label><input class="input" type="number" step="any" min="0.01" id="um-amt" required></div>` +
      `<div class="field"><label>Note / Description</label><input class="input" id="um-note" placeholder="e.g. Grocery items"></div>` +
      `<div class="modal-foot"><button type="button" class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button><button type="submit" class="btn btn-accent">Add Udhaar</button></div>` +
      `</form>`
    );
  }

  function openPayModal(customerId) {
    const c = ST.findCustomer(S, customerId);
    if (!c) return;
    openModal(
      `<div class="modal-head"><h3 class="modal-title">Receive Payment — ${esc(c.n)}</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<div class="card card-brand mb-2">Pending Balance: <b class="text-bad" style="font-size:19px;">${DS.fmtINR(c.balance)}</b></div>` +
      `<form id="pay-modal-form">` +
      `<input type="hidden" id="pm-id" value="${esc(c.id)}">` +
      `<div class="field"><label>Amount Received ₹ *</label><input class="input" type="number" step="any" min="0.01" max="${c.balance}" id="pm-amt" value="${c.balance}" required></div>` +
      `<div class="btn-group mb-2">` +
      `<button type="button" class="btn btn-sm btn-soft" onclick="document.getElementById('pm-amt').value=${c.balance}">Full (${DS.fmtINR(c.balance)})</button>` +
      `<button type="button" class="btn btn-sm btn-soft" onclick="document.getElementById('pm-amt').value=${Math.max(1, Math.round(c.balance / 2))}">Half</button>` +
      `</div>` +
      `<div class="field"><label>Note (optional)</label><input class="input" id="pm-note" placeholder="Cash / UPI payment"></div>` +
      `<div class="modal-foot"><button type="button" class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button><button type="submit" class="btn btn-wa">Save Payment</button></div>` +
      `</form>`
    );
  }

  function openLedgerModal(customerId) {
    const c = ST.findCustomer(S, customerId);
    if (!c) return;
    const rows = S.ledger.filter((l) => l.customerId === c.id || l.customerName.toLowerCase() === c.n.toLowerCase());
    openModal(
      `<div class="modal-head"><h3 class="modal-title">${esc(c.n)} — Transaction Ledger</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<div class="grid-3 mb-2">` +
      `<div class="card card-tight mb-0"><div class="muted">Total Borrowed</div><b>${DS.fmtINR(c.totalBorrowed)}</b></div>` +
      `<div class="card card-tight mb-0"><div class="muted">Total Paid</div><b class="text-ok">${DS.fmtINR(c.totalPaid)}</b></div>` +
      `<div class="card card-tight mb-0"><div class="muted">Remaining</div><b class="${c.balance > 0 ? "text-bad" : "text-ok"}">${DS.fmtINR(c.balance)}</b></div>` +
      `</div>` +
      (rows.length
        ? `<div class="table-wrap"><table class="tbl" style="min-width:420px;"><thead><tr><th>Date</th><th>Description</th><th class="num">Added</th><th class="num">Paid</th><th class="num">Bal</th></tr></thead><tbody>` +
          rows
            .map(
              (l) =>
                `<tr><td class="nowrap">${fmtDateTime(l.t)}</td><td>${esc(l.note)}${l.billNo ? ` <span class="badge badge-mute">${esc(l.billNo)}</span>` : ""}</td>` +
                `<td class="num text-bad">${l.added > 0 ? DS.fmtINR(l.added) : "—"}</td>` +
                `<td class="num text-ok">${l.paid > 0 ? DS.fmtINR(l.paid) : "—"}</td>` +
                `<td class="num"><b>${DS.fmtINR(l.balance)}</b></td></tr>`
            )
            .join("") +
          `</tbody></table></div>`
        : `<div class="muted">No transactions recorded yet for this customer.</div>`) +
      `<div class="modal-foot">` +
      (c.balance > 0 ? `<button class="btn btn-wa" data-act="wa-remind" data-val="${esc(c.id)}">WhatsApp Reminder</button><button class="btn" data-act="open-pay-modal" data-val="${esc(c.id)}">${esc(T("receive_pay"))}</button>` : "") +
      `<button class="btn btn-soft" data-act="close-modal">${esc(T("close"))}</button></div>`,
      { wide: true }
    );
  }

  function openWhatsAppReviewModal(customerId, langOverride, isQueue) {
    const c = ST.findCustomer(S, customerId);
    if (!c) return;
    const rem = WA.buildCustomerReminder(S, c, langOverride);
    const queueBar = isQueue && ui.waQueue
      ? `<div class="mb-1"><div class="small muted">Reminder ${ui.waQueue.idx + 1} of ${ui.waQueue.list.length} · ${ui.waQueue.opened} opened so far</div><div class="progress"><div style="width:${((ui.waQueue.idx + 1) / ui.waQueue.list.length) * 100}%"></div></div></div>`
      : "";

    const langBtns = [["hg", "Hinglish"], ["hi", "हिंदी"], ["en", "English"]]
      .map(
        ([code, label]) =>
          `<button type="button" class="chip ${rem.lang === code ? "on" : ""}" data-act="wa-switch-lang" data-id="${esc(c.id)}" data-lang="${code}" data-queue="${isQueue ? "1" : "0"}">${label}</button>`
      )
      .join("");

    const phoneNotice = rem.hasValidPhone
      ? `<div class="small text-ok mb-1">Registered mobile: <b>${esc(rem.phoneDisplay)}</b> (official wa.me link with recipient number)</div>`
      : `<div class="card card-tight card-warn small mb-1">No mobile number saved for ${esc(c.n)}. <button class="btn btn-sm btn-soft" data-act="edit-cust" data-val="${esc(c.id)}">Add Phone</button> Or continue to pick the contact manually inside WhatsApp.</div>`;

    openModal(
      `<div class="modal-head"><h3 class="modal-title">Review WhatsApp Reminder</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      queueBar +
      phoneNotice +
      `<div class="chip-row">${langBtns}</div>` +
      `<div class="field"><label>Message preview (editable before opening WhatsApp)</label><textarea class="textarea" id="wa-msg-edit" rows="6">${esc(rem.message)}</textarea></div>` +
      `<div class="small muted">Opening WhatsApp lets you review and manually press Send. This app does not claim the message was delivered.</div>` +
      `<div class="modal-foot">` +
      (isQueue ? `<button class="btn btn-soft" data-act="wa-queue-skip">Skip</button>` : `<button class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button>`) +
      `<button class="btn btn-wa" id="wa-open-confirm">Open WhatsApp to Send</button>` +
      `</div>`
    );

    const btn = document.getElementById("wa-open-confirm");
    if (btn) {
      btn.addEventListener("click", () => {
        const edited = document.getElementById("wa-msg-edit").value;
        const url = WA.buildClickToChatUrl(c.phone, edited);
        WA.openClickToChat(url);
        c.lastRemindedAt = Date.now();
        ST.saveState(S);
        toast(`WhatsApp opened for ${c.n} (manual send required)`, "ok");
        if (isQueue && ui.waQueue) {
          ui.waQueue.opened += 1;
          advanceWaQueue();
        } else {
          closeModal();
          render();
        }
      });
    }
  }

  function advanceWaQueue() {
    if (!ui.waQueue) {
      closeModal();
      return render();
    }
    ui.waQueue.idx += 1;
    if (ui.waQueue.idx >= ui.waQueue.list.length) {
      const opened = ui.waQueue.opened;
      ui.waQueue = null;
      closeModal();
      toast(`Queue finished. WhatsApp opened for ${opened} customer(s).`, "ok");
      return render();
    }
    openWhatsAppReviewModal(ui.waQueue.list[ui.waQueue.idx], ui.waQueue.lang, true);
  }

  function openSupplierOrderModal() {
    const plan = ST.getPlan(S);
    if (!plan.order.length) {
      toast("No low-stock products to order right now.", "warn");
      return;
    }
    const supOpts = `<option value="">Default Supplier${S.settings.supplierPhone ? " (" + esc(ST.formatPhoneDisplay(S.settings.supplierPhone)) + ")" : ""}</option>` +
      S.suppliers.map((s) => `<option value="${esc(s.id)}">${esc(s.n)}${s.phone ? " (" + esc(ST.formatPhoneDisplay(s.phone)) + ")" : ""}</option>`).join("");
    const preview = WA.buildSupplierOrder(S, null, plan.order, S.settings.reminderLang);

    openModal(
      `<div class="modal-head"><h3 class="modal-title">Send Supplier Order on WhatsApp</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<div class="field"><label>Select Supplier</label><select class="select" id="so-sup">${supOpts}</select></div>` +
      `<div class="field"><label>Order Message (editable)</label><textarea class="textarea" id="so-msg" rows="7">${esc(preview.message)}</textarea></div>` +
      `<div class="modal-foot"><button class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button><button class="btn btn-wa" id="so-send">Open WhatsApp</button></div>`
    );

    const sel = document.getElementById("so-sup");
    const msgEl = document.getElementById("so-msg");
    if (sel) {
      sel.addEventListener("change", () => {
        const sup = sel.value ? ST.findSupplier(S, sel.value) : null;
        msgEl.value = WA.buildSupplierOrder(S, sup, plan.order, S.settings.reminderLang).message;
      });
    }
    const sendBtn = document.getElementById("so-send");
    if (sendBtn) {
      sendBtn.addEventListener("click", () => {
        const sup = sel.value ? ST.findSupplier(S, sel.value) : null;
        const phone = (sup && sup.phone) || S.settings.supplierPhone || "";
        WA.openClickToChat(WA.buildClickToChatUrl(phone, msgEl.value));
        toast("WhatsApp opened with supplier order (manual send required)", "ok");
        closeModal();
      });
    }
  }

  function openSupplierModal(id) {
    const s = id ? ST.findSupplier(S, id) : null;
    openModal(
      `<div class="modal-head"><h3 class="modal-title">${s ? "Edit Supplier" : "Add Supplier"}</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      `<form id="sup-modal-form">` +
      `<input type="hidden" id="sm-id" value="${esc(s ? s.id : "")}">` +
      `<div class="field"><label>Supplier Name *</label><input class="input" id="sm-name" value="${esc(s ? s.n : "")}" required></div>` +
      `<div class="field"><label>WhatsApp Mobile Number</label><input class="input" id="sm-phone" value="${esc(s ? ST.formatPhoneDisplay(s.phone) : "")}" placeholder="9876543210"></div>` +
      `<div class="field"><label>Categories Supplied</label><input class="input" id="sm-cat" value="${esc(s ? s.categories : "")}" placeholder="e.g. Grains, Beverages"></div>` +
      `<div class="field"><label>Notes</label><input class="input" id="sm-note" value="${esc(s ? s.note : "")}" placeholder="Delivery days, terms"></div>` +
      `<div class="modal-foot"><button type="button" class="btn btn-soft" data-act="close-modal">${esc(T("cancel"))}</button><button type="submit" class="btn">${esc(T("save"))}</button></div>` +
      `</form>`
    );
  }

  function buildReceiptHTML(bill) {
    const shop = S.settings.shopName || "Dukaan Sahayak";
    const phone = S.settings.shopPhone ? `<div>${esc(S.settings.shopPhone)}</div>` : "";
    const lines = bill.lines
      .map(
        (l) =>
          `<tr><td>${esc(l.n)}</td><td>${l.q} × ${DS.fmtINRDec(l.p)}</td><td>${DS.fmtINRDec(l.q * l.p)}</td></tr>`
      )
      .join("");
    return (
      `<div class="receipt-box">` +
      `<div class="receipt-head"><h3>${esc(shop)}</h3>${phone}<div class="small">Bill: <b>${esc(bill.billNo)}</b> · ${fmtDateTime(bill.t)}</div>` +
      (bill.customerName ? `<div class="small">Customer: <b>${esc(bill.customerName)}</b></div>` : "") +
      `</div>` +
      `<table class="receipt-lines"><thead><tr><th style="text-align:left;">Item</th><th>Qty</th><th>Amt</th></tr></thead><tbody>${lines}</tbody></table>` +
      `<div class="receipt-total">` +
      `<div class="cart-summary-row"><span>Subtotal</span><span>${DS.fmtINRDec(bill.subtotal)}</span></div>` +
      (bill.discount > 0 ? `<div class="cart-summary-row"><span>Discount</span><span>−${DS.fmtINRDec(bill.discount)}</span></div>` : "") +
      `<div class="cart-summary-row" style="font-size:17px;"><span>TOTAL</span><span>${DS.fmtINRDec(bill.total)}</span></div>` +
      `<div class="small" style="text-align:right;">Mode: ${bill.paymentType === "credit" ? "UDHAAR (Credit)" : "CASH"}</div>` +
      `</div>` +
      `<div class="receipt-foot">Dhanyavaad! Visit Again<br>${esc(shop)}</div>` +
      `</div>`
    );
  }

  function openReceiptModal(bill) {
    const receiptHtml = buildReceiptHTML(bill);
    document.getElementById("print-area").innerHTML = receiptHtml;
    openModal(
      `<div class="modal-head"><h3 class="modal-title">Bill Receipt — ${esc(bill.billNo)}</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      receiptHtml +
      `<div class="modal-foot">` +
      `<button class="btn btn-wa" id="rc-wa">Share on WhatsApp</button>` +
      `<button class="btn" id="rc-print">🖨 ${esc(T("print"))}</button>` +
      `<button class="btn btn-soft" data-act="close-modal">${esc(T("close"))}</button>` +
      `</div>`
    );
    document.getElementById("rc-print").addEventListener("click", () => {
      document.getElementById("print-area").innerHTML = receiptHtml;
      window.print();
    });
    document.getElementById("rc-wa").addEventListener("click", () => {
      const cust = bill.customerId ? ST.findCustomer(S, bill.customerId) : null;
      const msg = DS.billReceiptText(bill, S.settings.shopName, DS.lang(S));
      WA.openClickToChat(WA.buildClickToChatUrl(cust ? cust.phone : "", msg));
    });
  }

  // ---- Barcode Scanner (Hardware / Browser permitting) ----
  function stopScanner() {
    if (ui.scannerTimer) {
      clearInterval(ui.scannerTimer);
      ui.scannerTimer = null;
    }
    if (ui.scannerStream) {
      ui.scannerStream.getTracks().forEach((tr) => tr.stop());
      ui.scannerStream = null;
    }
  }

  function openBarcodeScanner(target) {
    const supported = typeof window.BarcodeDetector !== "undefined" && navigator.mediaDevices && navigator.mediaDevices.getUserMedia;
    openModal(
      `<div class="modal-head"><h3 class="modal-title">Barcode Scanner</h3><button class="modal-close" data-act="close-modal">×</button></div>` +
      (supported
        ? `<video id="scan-video" class="scanner-video" autoplay playsinline muted></video><div class="muted mt-1" id="scan-status">Starting camera… point at a barcode.</div>`
        : `<div class="card card-tight card-warn small">Live camera barcode scanning (<code>BarcodeDetector</code> API) is not supported in this browser/device. Use Chrome on Android/HTTPS, or type the barcode manually below.</div>`) +
      `<div class="field mt-2"><label>Manual Barcode Entry</label><div style="display:flex;gap:8px;"><input class="input" id="manual-barcode" placeholder="Enter barcode digits"><button class="btn" id="manual-barcode-go">Use</button></div></div>` +
      `<div class="modal-foot"><button class="btn btn-soft" data-act="close-modal">${esc(T("close"))}</button></div>`
    );

    const handleCode = (code) => {
      code = String(code || "").trim();
      if (!code) return;
      closeModal();
      if (target === "stock") {
        const inp = document.getElementById("st-barcode");
        if (inp) inp.value = code;
        toast(`Barcode filled: ${code}`, "ok");
      } else {
        const found = ST.findItemByBarcode(S, code);
        if (found) {
          if (ST.isExpired(found)) {
            toast(`${found.n} is expired and cannot be billed`, "bad");
          } else if ((ui.cart[found.id] || 0) < found.q) {
            ui.cart[found.id] = (ui.cart[found.id] || 0) + 1;
            toast(`Added ${found.n} to bill`, "ok");
          } else {
            toast(`No more stock for ${found.n}`, "warn");
          }
          render();
        } else {
          ui.billSearch = code;
          toast(`No product matches barcode ${code}`, "warn");
          render();
        }
      }
    };

    document.getElementById("manual-barcode-go").addEventListener("click", () => {
      handleCode(document.getElementById("manual-barcode").value);
    });

    if (supported) {
      navigator.mediaDevices
        .getUserMedia({ video: { facingMode: "environment" } })
        .then((stream) => {
          ui.scannerStream = stream;
          const video = document.getElementById("scan-video");
          if (!video) return stopScanner();
          video.srcObject = stream;
          const detector = new window.BarcodeDetector();
          const status = document.getElementById("scan-status");
          if (status) status.textContent = "Camera ready. Hold barcode steady.";
          ui.scannerTimer = setInterval(async () => {
            if (!video || video.readyState < 2) return;
            try {
              const codes = await detector.detect(video);
              if (codes && codes.length && codes[0].rawValue) {
                handleCode(codes[0].rawValue);
              }
            } catch (e) {}
          }, 450);
        })
        .catch(() => {
          const status = document.getElementById("scan-status");
          if (status) status.textContent = "Camera access denied or unavailable. Enter barcode manually.";
        });
    }
  }

  // ---- AI Helpers & Runner ----
  // Strictly local phone lookup — customer numbers are NEVER sent to any LLM API
  function resolveDraftRecipient(d) {
    if (!d) return null;
    const rawName = String(d.recipientName || "").trim();
    if (d.recipientType === "supplier" && rawName) {
      const sup = ST.findSupplier(S, rawName);
      if (sup) return { type: "supplier", name: sup.n, phone: sup.phone || S.settings.supplierPhone || "" };
    }
    if (rawName) {
      const cust = ST.findCustomer(S, rawName);
      if (cust) return { type: "customer", id: cust.id, name: cust.n, phone: cust.phone || "" };
      const sup = ST.findSupplier(S, rawName);
      if (sup) return { type: "supplier", name: sup.n, phone: sup.phone || S.settings.supplierPhone || "" };
    }
    if (d.recipientType === "supplier" && S.settings.supplierPhone) {
      return { type: "supplier", name: "Supplier", phone: S.settings.supplierPhone };
    }
    return null;
  }

  async function refreshAIHealth(showToast) {
    const h = await AI.checkBackendHealth(S);
    ui.aiHealth = h;
    if (showToast) {
      if (h.mode === "claude_host") toast("AI connected via Claude Host.", "ok");
      else if (h.mode === "backend_ready") toast(`AI connected: ${h.provider.toUpperCase()} (${h.model})`, "ok");
      else if (h.mode === "backend_no_key") toast("Backend reachable, but API key is missing in server/.env.", "warn");
      else toast(`AI backend offline at ${h.endpoint}`, "warn");
    }
    if (ui.tab === "ai" || showToast) render();
  }

  async function triggerAI(taskText) {
    if (ui.aiBusy) return;
    const text = String(taskText !== undefined ? taskText : ui.aiTaskText).trim();
    if (!text && !ui.aiPhoto) {
      toast("Enter a task or choose a notebook photo first.", "warn");
      return;
    }
    ui.aiTaskText = text;
    ui.aiBusy = true;
    ui.aiLog = [];
    ui.aiDrafts = [];
    ui.aiPendingActions = [];
    ui.aiReply = "Working…";
    render();

    try {
      const res = await AI.runTask(text, ui.aiPhoto, {
        getState: () => S,
        accessToken: ui.aiAccessToken,
        onLog: (msg) => ui.aiLog.push(msg),
        onDraft: (d) => ui.aiDrafts.push(d),
        onProposeAction: (proposal) => ui.aiPendingActions.push(proposal)
      });
      ui.aiHealth = AI.getLastHealth();
      ui.aiReply = res.text;
      if (res.unavailable) {
        toast("AI service not connected.", "warn");
      } else if (ui.aiPendingActions.length) {
        toast(`Review ${ui.aiPendingActions.length} proposed action(s) before saving.`, "warn");
      }
    } catch (err) {
      ui.aiReply = "Could not complete task: " + (err && err.message ? err.message : "Unknown error");
      toast("AI task failed", "bad");
    } finally {
      ui.aiBusy = false;
      ui.aiPhoto = null;
      ui.aiPhotoUrl = "";
      render();
    }
  }

  // ---- Global Event Delegation ----
  document.addEventListener("click", (e) => {
    if (e.target.closest("[data-stop]")) {
      const actEl = e.target.closest("[data-act]");
      if (!actEl) return;
    }
    const el = e.target.closest("[data-act]");
    if (!el) return;
    const act = el.dataset.act;
    const val = el.dataset.val;

    try {
      if (act === "modal-backdrop") {
        if (e.target === el) closeModal();
        return;
      }
      if (act === "close-modal") return closeModal();

      if (act === "tab") {
        ui.tab = val;
        render();
        if (val === "ai") refreshAIHealth(false);
        window.scrollTo(0, 0);
        return;
      }

      if (act === "set-lang") {
        S.lang = val;
        S.hi = val !== "en";
        ST.saveState(S);
        render();
        return;
      }

      if (act === "brief") {
        const b = AI.buildMorningBriefing(S);
        AI.speakText(b.text, b.lang);
        toast("Playing morning briefing…", "ok");
        return;
      }

      if (act === "quick-stock") {
        ui.tab = "stock";
        ui.stockSub = "list";
        ui.editingItemId = null;
        render();
        const nm = document.getElementById("st-name");
        if (nm) nm.focus();
        return;
      }

      // Billing cart
      if (act === "bill-cat") { ui.billCat = val; return render(); }
      if (act === "cart-inc") {
        const it = ST.findItem(S, val);
        if (!it) return;
        if (ST.isExpired(it)) return toast(`${it.n} is expired (${it.e}) — do not sell!`, "bad");
        const cur = ui.cart[it.id] || 0;
        if (cur + 1 > it.q) return toast(`Only ${it.q} ${it.n} in stock`, "warn");
        ui.cart[it.id] = cur + 1;
        return render();
      }
      if (act === "cart-dec") {
        const cur = ui.cart[val] || 0;
        if (cur <= 1) delete ui.cart[val];
        else ui.cart[val] = cur - 1;
        return render();
      }
      if (act === "cart-clear") {
        ui.cart = {};
        ui.billDiscountInput = "";
        return render();
      }
      if (act === "scroll-cart") {
        const cp = document.getElementById("cart-panel");
        if (cp) cp.scrollIntoView({ behavior: "smooth" });
        return;
      }
      if (act === "checkout") {
        if (ui.billSubmitting) return;
        const lines = cartLines().map((l) => ({ itemId: l.it.id, qty: l.qty }));
        if (!lines.length) return toast("Cart is empty", "warn");
        if (val === "credit" && !ui.billCustomerId) {
          toast("Select a customer first for udhaar bill", "warn");
          const sel = document.getElementById("bill-cust");
          if (sel) sel.focus();
          return;
        }
        ui.billSubmitting = true;
        try {
          const bill = ST.createBill(S, {
            lines,
            discountType: ui.billDiscountType,
            discountInput: ui.billDiscountInput,
            paymentType: val,
            customerId: val === "credit" ? ui.billCustomerId : "",
            requestId: ST.uid("req")
          });
          ST.saveState(S);
          ui.cart = {};
          ui.billDiscountInput = "";
          ui.billCustomerId = "";
          toast(`Bill ${bill.billNo} saved (${DS.fmtINRDec(bill.total)})`, "ok");
          render();
          openReceiptModal(bill);
        } finally {
          ui.billSubmitting = false;
        }
        return;
      }
      if (act === "view-bill") {
        const bill = S.bills.find((b) => b.id === val);
        if (bill) openReceiptModal(bill);
        return;
      }

      // Stock
      if (act === "stock-sub") { ui.stockSub = val; return render(); }
      if (act === "stock-filter") { ui.stockFilter = val; return render(); }
      if (act === "edit-item") {
        ui.tab = "stock";
        ui.stockSub = "list";
        ui.editingItemId = val;
        render();
        const card = document.getElementById("stock-form-card");
        if (card) card.scrollIntoView({ behavior: "smooth" });
        return;
      }
      if (act === "cancel-edit-item") { ui.editingItemId = null; return render(); }
      if (act === "del-item") {
        const it = ST.findItem(S, val);
        if (!it) return;
        confirmDialog(
          "Delete Product?",
          `Remove "${it.n}" (${it.q} pcs in stock) from inventory? Historical bills stay preserved.`,
          "Delete Product",
          () => {
            ST.deleteItem(S, it.id);
            delete ui.cart[it.id];
            if (ui.editingItemId === it.id) ui.editingItemId = null;
            ST.saveState(S);
            toast(`Deleted ${it.n}`, "ok");
            render();
          },
          true
        );
        return;
      }

      // Udhaar & Customers
      if (act === "due-sub") { ui.dueSub = val; return render(); }
      if (act === "due-filter") { ui.dueFilter = val; return render(); }
      if (act === "open-cust-modal") return openCustomerModal(null, el.dataset.from === "bill");
      if (act === "edit-cust") return openCustomerModal(val, false);
      if (act === "open-udhaar-modal") return openUdhaarModal();
      if (act === "open-pay-modal") return openPayModal(val);
      if (act === "view-ledger") return openLedgerModal(val);
      if (act === "del-cust") {
        const c = ST.findCustomer(S, val);
        if (!c) return;
        confirmDialog(
          "Delete Customer?",
          `Delete "${c.n}" from your customer directory? Ledger history will stay saved.`,
          "Delete",
          () => {
            ST.deleteCustomer(S, c.id);
            ST.saveState(S);
            toast(`Deleted ${c.n}`, "ok");
            render();
          },
          true
        );
        return;
      }

      // WhatsApp reminders
      if (act === "wa-remind") return openWhatsAppReviewModal(val, null, false);
      if (act === "wa-switch-lang") {
        return openWhatsAppReviewModal(el.dataset.id, el.dataset.lang, el.dataset.queue === "1");
      }
      if (act === "start-wa-queue") {
        const ids = S.customers
          .filter((c) => c.balance > 0.004)
          .sort((a, b) => (a.oldestPendingAt || a.createdAt) - (b.oldestPendingAt || b.createdAt))
          .map((c) => c.id);
        if (!ids.length) return toast("No pending udhaar customers!", "ok");
        ui.waQueue = { list: ids, idx: 0, lang: S.settings.reminderLang || "hg", opened: 0 };
        return openWhatsAppReviewModal(ids[0], ui.waQueue.lang, true);
      }
      if (act === "wa-queue-skip") return advanceWaQueue();
      if (act === "open-supplier-order") return openSupplierOrderModal();

      // Reports
      if (act === "rep-range") { ui.reportRange = Number(val); return render(); }
      if (act === "rep-chart") { ui.reportChart = val; return render(); }

      // AI
      if (act === "ai-check-health") {
        const urlInp = document.getElementById("set-ai-url");
        if (urlInp) {
          S.settings.aiEndpoint = urlInp.value.trim();
          ST.saveState(S);
        }
        return refreshAIHealth(true);
      }
      if (act === "ai-run") {
        const inp = document.getElementById("ai-task");
        return triggerAI(inp ? inp.value : ui.aiTaskText);
      }
      if (act === "ai-prompt") {
        ui.tab = "ai";
        ui.aiTaskText = val;
        return triggerAI(val);
      }
      if (act === "ai-toggle-action") {
        const item = ui.aiPendingActions.find((a) => a.id === val);
        if (item) item.selected = Boolean(el.checked);
        return;
      }
      if (act === "ai-approve-actions") {
        const toRun = val === "all"
          ? ui.aiPendingActions.slice()
          : ui.aiPendingActions.filter((a) => a.selected);
        if (!toRun.length) return toast("Select at least one action to approve.", "warn");
        // Snapshot right before applying confirmed actions so Undo works cleanly
        ui.aiBefore = JSON.stringify(S);
        let applied = 0;
        const remaining = [];
        for (const a of ui.aiPendingActions) {
          if (val === "all" || a.selected) {
            try {
              const logMsg = AI.executeConfirmedAction(S, a);
              ui.aiLog.push(logMsg);
              applied += 1;
            } catch (err) {
              ui.aiLog.push(`✗ Failed (${a.summary}): ${err.message}`);
              a.warnings = [...(a.warnings || []), err.message];
              a.selected = false;
              remaining.push(a);
            }
          } else {
            remaining.push(a);
          }
        }
        ST.saveState(S);
        ui.aiPendingActions = remaining;
        if (applied > 0) toast(`Applied ${applied} confirmed AI action(s). Undo is available.`, "ok");
        else toast("No actions could be applied. Check warnings.", "bad");
        return render();
      }
      if (act === "ai-reject-actions") {
        const count = ui.aiPendingActions.length;
        ui.aiPendingActions = [];
        ui.aiLog.push(`✕ Rejected ${count} proposed action(s). No records changed.`);
        toast("Proposed actions rejected. Shop data unchanged.", "ok");
        return render();
      }
      if (act === "ai-clear-photo") { ui.aiPhoto = null; ui.aiPhotoUrl = ""; return render(); }
      if (act === "ai-speak") { AI.speakText(ui.aiReply); return; }
      if (act === "ai-send-draft") {
        const d = ui.aiDrafts[Number(val)];
        if (!d) return;
        const matched = resolveDraftRecipient(d);
        const phone = matched ? matched.phone : "";
        const url = WA.buildClickToChatUrl(phone, d.message);
        WA.openClickToChat(url);
        if (matched && matched.type === "customer" && matched.id) {
          const c = ST.findCustomer(S, matched.id);
          if (c) { c.lastRemindedAt = Date.now(); ST.saveState(S); }
        }
        toast(phone ? `WhatsApp opened for ${matched.name} (manual send required)` : "WhatsApp opened (pick contact manually & send)", "ok");
        return;
      }
      if (act === "ai-undo") {
        if (!ui.aiBefore) return;
        S = ST.migrateState(JSON.parse(ui.aiBefore));
        ST.saveState(S);
        ui.aiBefore = null;
        ui.aiLog = [];
        ui.aiDrafts = [];
        ui.aiPendingActions = [];
        ui.aiReply = "Last AI change undone.";
        ui.cart = {};
        toast("Undid last AI change", "ok");
        return render();
      }

      // More / Suppliers / Backup
      if (act === "more-sub") { ui.moreSub = val; return render(); }
      if (act === "open-sup-modal") return openSupplierModal(null);
      if (act === "edit-sup") return openSupplierModal(val);
      if (act === "del-sup") {
        const s = ST.findSupplier(S, val);
        if (!s) return;
        confirmDialog("Delete Supplier?", `Remove "${s.n}"?`, "Delete", () => {
          ST.deleteSupplier(S, s.id);
          ST.saveState(S);
          toast(`Deleted ${s.n}`, "ok");
          render();
        }, true);
        return;
      }
      if (act === "download-json") {
        downloadFile(`dukaan-sahayak-backup-${ST.isoDate()}.json`, JSON.stringify(S, null, 2), "application/json");
        toast("Backup JSON downloaded", "ok");
        return;
      }
      if (act === "export-csv") {
        const csv = ST.exportCSV(S, val);
        downloadFile(`dukaan-sahayak-${val}-${ST.isoDate()}.csv`, "\uFEFF" + csv, "text/csv;charset=utf-8");
        toast(`Exported ${val} CSV`, "ok");
        return;
      }
      if (act === "bk-show") {
        const ta = document.getElementById("bk-text");
        if (ta) {
          ta.value = JSON.stringify(S);
          ta.select();
        }
        return;
      }
      if (act === "bk-preview") {
        const ta = document.getElementById("bk-text");
        const parsed = ST.validateAndParseBackup(ta ? ta.value : "");
        const sm = parsed.summary;
        confirmDialog(
          "Confirm Restore Backup",
          `Found ${sm.items} product(s), ${sm.customers} customer(s), ${sm.sales} sale line(s), ${sm.bills} bill(s), and ${sm.ledger} ledger record(s)${sm.isLegacy ? " (Legacy v1 backup will be safely migrated)." : "."} Replace current browser data?`,
          "Restore Data",
          () => {
            S = parsed.state;
            ST.saveState(S);
            ui.cart = {};
            toast("Backup restored successfully!", "ok");
            render();
          },
          true
        );
        return;
      }

      if (act === "scan-barcode") return openBarcodeScanner(val);
    } catch (err) {
      toast(err && err.message ? err.message : "Action failed", "bad");
    }
  });

  document.addEventListener("input", (e) => {
    const id = e.target.id;
    const refocus = (elId, pos) => {
      const inp = document.getElementById(elId);
      if (!inp) return;
      inp.focus();
      try {
        if (pos !== null && pos !== undefined && inp.type !== "number" && typeof inp.setSelectionRange === "function") {
          inp.setSelectionRange(pos, pos);
        }
      } catch (err) {}
    };
    if (id === "bill-search") {
      ui.billSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      refocus("bill-search", pos);
    } else if (id === "stock-search") {
      ui.stockSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      refocus("stock-search", pos);
    } else if (id === "due-search") {
      ui.dueSearch = e.target.value;
      const pos = e.target.selectionStart;
      render();
      refocus("due-search", pos);
    } else if (id === "bill-disc-val") {
      ui.billDiscountInput = e.target.value;
      render();
      refocus("bill-disc-val", null);
    } else if (id === "ai-task") {
      ui.aiTaskText = e.target.value;
    } else if (id === "ai-access-token") {
      ui.aiAccessToken = e.target.value;
    }
  });

  document.addEventListener("change", (e) => {
    const id = e.target.id;
    if (id === "bill-disc-type") { ui.billDiscountType = e.target.value; render(); }
    if (id === "bill-cust") { ui.billCustomerId = e.target.value; }
    if (id === "stock-cat-filter") { ui.stockCat = e.target.value; render(); }
    if (id === "ai-photo") {
      const f = e.target.files && e.target.files[0];
      if (f) {
        ui.aiPhoto = f;
        const r = new FileReader();
        r.onload = () => { ui.aiPhotoUrl = r.result; render(); };
        r.readAsDataURL(f);
      }
    }
    if (id === "bk-file") {
      const f = e.target.files && e.target.files[0];
      if (f) {
        const r = new FileReader();
        r.onload = () => {
          const ta = document.getElementById("bk-text");
          if (ta) ta.value = String(r.result || "");
          toast("Backup file loaded. Click 'Preview & Restore'.", "ok");
        };
        r.readAsText(f);
      }
    }
  });

  document.addEventListener("submit", (e) => {
    e.preventDefault();
    const id = e.target.id;
    try {
      if (id === "stock-form") {
        const data = {
          id: ui.editingItemId || undefined,
          n: document.getElementById("st-name").value,
          category: document.getElementById("st-cat").value,
          barcode: document.getElementById("st-barcode").value,
          q: document.getElementById("st-qty").value,
          cost: document.getElementById("st-cost").value,
          p: document.getElementById("st-price").value,
          minQty: document.getElementById("st-min").value,
          e: document.getElementById("st-exp").value
        };
        const saved = ST.upsertStock(S, data);
        ST.saveState(S);
        ui.editingItemId = null;
        toast(`Saved "${saved.n}" (${saved.q} pcs)`, "ok");
        render();
      } else if (id === "cust-modal-form") {
        const c = ST.upsertCustomer(S, {
          id: document.getElementById("cm-id").value || undefined,
          n: document.getElementById("cm-name").value,
          phone: document.getElementById("cm-phone").value,
          consentOptIn: document.getElementById("cm-consent").checked
        });
        ST.saveState(S);
        if (document.getElementById("cm-from").value === "bill") {
          ui.billCustomerId = c.id;
        }
        closeModal();
        toast(`Saved customer "${c.n}"`, "ok");
        render();
      } else if (id === "udhaar-modal-form") {
        const res = ST.addUdhaar(
          S,
          document.getElementById("um-name").value,
          document.getElementById("um-amt").value,
          document.getElementById("um-note").value || "Manual udhaar",
          { phone: document.getElementById("um-phone").value, requestId: ST.uid("ud") }
        );
        ST.saveState(S);
        closeModal();
        if (res) toast(`Added ${DS.fmtINR(res.entry.added)} udhaar for ${res.customer.n}`, "ok");
        render();
      } else if (id === "pay-modal-form") {
        const res = ST.receivePayment(
          S,
          document.getElementById("pm-id").value,
          document.getElementById("pm-amt").value,
          document.getElementById("pm-note").value,
          { requestId: ST.uid("pay") }
        );
        ST.saveState(S);
        closeModal();
        if (res) toast(`Received ${DS.fmtINR(res.got)} from ${res.customer.n}. Remaining: ${DS.fmtINR(res.customer.balance)}`, "ok");
        render();
      } else if (id === "sup-modal-form") {
        const sup = ST.upsertSupplier(S, {
          id: document.getElementById("sm-id").value || undefined,
          n: document.getElementById("sm-name").value,
          phone: document.getElementById("sm-phone").value,
          categories: document.getElementById("sm-cat").value,
          note: document.getElementById("sm-note").value
        });
        ST.saveState(S);
        closeModal();
        toast(`Saved supplier "${sup.n}"`, "ok");
        render();
      } else if (id === "purchase-form") {
        const rec = ST.recordPurchase(S, {
          supplierId: document.getElementById("pu-sup").value,
          itemName: document.getElementById("pu-item").value,
          qty: document.getElementById("pu-qty").value,
          unitCost: document.getElementById("pu-cost").value,
          sellingPrice: document.getElementById("pu-sell").value,
          expiry: document.getElementById("pu-exp").value
        });
        ST.saveState(S);
        toast(`Recorded purchase: ${rec.qty} ${rec.itemName} (${DS.fmtINRDec(rec.total)})`, "ok");
        render();
      } else if (id === "settings-form") {
        const rawPh = document.getElementById("set-phone").value.trim();
        if (rawPh && !ST.isValidPhone(rawPh)) throw new Error("Enter a valid shop phone number");
        const rawSupPh = document.getElementById("set-sup-phone").value.trim();
        if (rawSupPh && !ST.isValidPhone(rawSupPh)) throw new Error("Enter a valid supplier WhatsApp phone number");
        S.settings.shopName = document.getElementById("set-shop").value.trim() || "Dukaan Sahayak";
        S.settings.shopPhone = rawPh ? ST.formatPhoneDisplay(rawPh) : "";
        S.settings.upiId = document.getElementById("set-upi").value.trim();
        S.settings.supplierPhone = rawSupPh ? ST.normalizePhone(rawSupPh) : "";
        S.settings.reminderLang = document.getElementById("set-rem-lang").value;
        S.settings.defaultMinQty = Math.max(0, Math.floor(Number(document.getElementById("set-min").value) || 0));
        const aiUrlEl = document.getElementById("set-ai-url");
        if (aiUrlEl) S.settings.aiEndpoint = aiUrlEl.value.trim().replace(/\/+$/, "");
        ST.saveState(S);
        toast("Shop settings saved", "ok");
        render();
      }
    } catch (err) {
      toast(err && err.message ? err.message : "Please check your input", "bad");
    }
  });

  // Initial render
  render();
})();
