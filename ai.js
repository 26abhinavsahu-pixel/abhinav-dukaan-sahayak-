/* Dukaan Sahayak - Dual-Mode AI Assistant (Claude Artifact + Secure Backend Proxy) & Speech
 *
 * Security & Privacy:
 * - Zero API keys in frontend HTML/JS or localStorage.
 * - Customer phone numbers are NEVER included in shopContext or tool results sent to any LLM.
 * - Mutating tools (make_sale, add_stock, add_udhaar, receive_payment) are proposed for
 *   explicit owner confirmation instead of auto-executing silently.
 * - Preserves existing window.claude Artifact compatibility intact.
 */
(function (root) {
  "use strict";
  const DS = (root.DS = root.DS || {});

  const MUTATING_TOOLS = new Set(["make_sale", "add_stock", "add_udhaar", "receive_payment"]);

  let claudeSample = null;
  if (root.claude && typeof root.claude.use === "function") {
    root.claude.use("sample").then((s) => {
      claudeSample = s;
    }).catch(() => {
      claudeSample = null;
    });
  }

  let lastHealth = null;

  function resolveEndpoint(S) {
    const custom = S && S.settings && String(S.settings.aiEndpoint || "").trim();
    if (custom) return custom.replace(/\/+$/, "");
    if (root.location && (root.location.protocol === "http:" || root.location.protocol === "https:")) {
      return root.location.origin;
    }
    return "http://localhost:3001";
  }

  async function checkBackendHealth(S) {
    if (claudeSample) {
      lastHealth = {
        mode: "claude_host",
        connected: true,
        configured: true,
        provider: "claude_artifact",
        model: "host-sample",
        visionEnabled: true,
        requiresAuth: false,
        endpoint: ""
      };
      return lastHealth;
    }

    const endpoint = resolveEndpoint(S);
    const controller = typeof AbortController !== "undefined" ? new AbortController() : null;
    const timer = controller ? setTimeout(() => controller.abort(), 2500) : null;
    try {
      const resp = await fetch(`${endpoint}/api/health`, {
        method: "GET",
        signal: controller ? controller.signal : undefined
      });
      if (!resp.ok) throw new Error(`HTTP ${resp.status}`);
      const data = await resp.json();
      lastHealth = {
        mode: data.configured ? "backend_ready" : "backend_no_key",
        connected: Boolean(data.configured),
        configured: Boolean(data.configured),
        provider: data.provider || "gemini",
        model: data.model || "",
        visionEnabled: Boolean(data.visionEnabled),
        requiresAuth: Boolean(data.requiresAuth),
        endpoint
      };
      return lastHealth;
    } catch (err) {
      lastHealth = {
        mode: "offline",
        connected: false,
        configured: false,
        provider: "",
        model: "",
        visionEnabled: false,
        requiresAuth: false,
        endpoint
      };
      return lastHealth;
    } finally {
      if (timer) clearTimeout(timer);
    }
  }

  function isAvailable() {
    return Boolean(claudeSample || (lastHealth && lastHealth.connected));
  }

  function getLastHealth() {
    return lastHealth;
  }

  function speakText(text, lang) {
    if (typeof root.speechSynthesis === "undefined" || typeof root.SpeechSynthesisUtterance === "undefined") {
      throw new Error("Voice playback is not supported in this browser.");
    }
    root.speechSynthesis.cancel();
    const u = new root.SpeechSynthesisUtterance(String(text || ""));
    if (lang) {
      u.lang = lang;
    } else {
      u.lang = /[\u0900-\u097F]/.test(String(text || "")) ? "hi-IN" : "en-IN";
    }
    root.speechSynthesis.speak(u);
  }

  function buildMorningBriefing(S) {
    const plan = DS.store.getPlan(S);
    const lang = DS.lang(S);
    const orderNames = plan.order.map((o) => o.item.n).join(", ");
    const firstNames = plan.first.map((i) => i.n).join(", ");
    const badNames = plan.bad.map((i) => i.n).join(", ");
    const askList = plan.ask.slice(0, 3);

    if (lang === "en") {
      const askStr = askList.map((c) => `${c.n} ${Math.round(c.balance)} rupees`).join(", ") || "no one";
      return {
        lang: "en-IN",
        text: `Good morning. To order: ${orderNames || "nothing"}. Sell first: ${firstNames || "nothing"}. Expired to remove: ${badNames || "nothing"}. Follow up payments: ${askStr}.`
      };
    }

    const askStr = askList.map((c) => `${c.n} ${Math.round(c.balance)} रुपये`).join(", ") || "किसी से नहीं";
    return {
      lang: "hi-IN",
      text: `नमस्ते। मंगाना है: ${orderNames || "कुछ नहीं"}। पहले बेचें: ${firstNames || "कुछ नहीं"}। हटाएँ: ${badNames || "कुछ नहीं"}। पैसे माँगें: ${askStr}।`
    };
  }

  // Strictly privacy-safe snapshot for LLM grounding — NO phone numbers ever included!
  function buildPrivacySafeContext(S) {
    const ST = DS.store;
    const plan = ST.getPlan(S);
    const rep7 = ST.getReports(S, 7);
    const rep30 = ST.getReports(S, 30);
    const dStr = ST.todayStr();

    return {
      shopName: S.settings.shopName || "Dukaan Sahayak",
      today: dStr,
      inventory: S.items.map((i) => ({
        name: i.n,
        category: i.category || "General",
        qty: i.q,
        minQty: i.minQty,
        sellingPrice: i.p,
        purchaseCost: i.cost,
        expiryDate: i.e || null,
        daysToExpiry: i.e ? ST.daysLeft(i) : null,
        status: ST.isExpired(i) ? "expired" : ST.isExpiringSoon(i) ? "expiring_soon" : ST.isLowStock(S, i) ? "low_stock" : "ok"
      })),
      alerts: {
        expired: plan.bad.map((i) => ({ name: i.n, qty: i.q, expiryDate: i.e })),
        expiringSoon: plan.first.map((i) => ({ name: i.n, qty: i.q, daysLeft: ST.daysLeft(i), valueAtRisk: ST.round2(i.q * i.p) })),
        lowStock: plan.order.map((o) => ({ name: o.item.n, qty: o.item.q, minQty: o.item.minQty, suggestedOrderQty: o.suggested, runwayDays: o.daysLeftStock < 999 ? o.daysLeftStock : null }))
      },
      salesSummary: {
        todaySalesTotal: rep7.todayTotal,
        soldTodayLines: S.sales.filter((s) => s.d === dStr).slice(-30).map((s) => ({ item: s.n, qty: s.q, amount: s.a, type: s.paymentType })),
        last7DaysRevenue: rep7.totalRevenue,
        last7DaysCash: rep7.cashSales,
        last7DaysCredit: rep7.creditSales,
        last30DaysRevenue: rep30.totalRevenue,
        last30DaysPaymentsCollected: rep30.paymentsCollected,
        last30DaysProfitCostTrackedOnly: rep30.estimatedProfit,
        costTrackedLines: rep30.costTrackedLines,
        missingCostLines: rep30.missingCostLines,
        topProducts30d: rep30.topProducts.map((p) => ({ name: p.name, qty: p.qty, revenue: p.revenue })),
        lowPerformingProducts30d: rep30.lowProducts.map((p) => ({ name: p.name, qtySold: p.qty, stockLeft: p.stock }))
      },
      pendingUdhaar: plan.ask.map((c) => ({
        name: c.n,
        balance: c.balance,
        daysPending: ST.dueAge(c.oldestPendingAt || c.createdAt)
      })),
      suppliers: S.suppliers.map((s) => ({ name: s.n, categories: s.categories }))
    };
  }

  // Build human-readable confirmation card metadata for a proposed mutating action
  function describeAction(S, tool, args) {
    const ST = DS.store;
    const warnings = [];
    let summary = "";
    let details = "";

    if (tool === "make_sale") {
      const lines = Array.isArray(args.lines) ? args.lines : [];
      let estTotal = 0;
      const parts = lines.map((l) => {
        const it = ST.findItem(S, l.item);
        const q = Number(l.qty) || 0;
        if (!it) {
          warnings.push(`Unknown product: "${l.item}"`);
          return `${q} × ${l.item} (not found)`;
        }
        if (ST.isExpired(it)) warnings.push(`${it.n} is EXPIRED (${it.e}) — do not sell!`);
        else if (ST.isExpiringSoon(it)) warnings.push(`${it.n} expires in ${ST.daysLeft(it)} day(s)`);
        if (q > it.q) warnings.push(`Only ${it.q} ${it.n} available in stock`);
        estTotal += q * it.p;
        return `${q} × ${it.n} (${DS.fmtINRDec(q * it.p)})`;
      });
      summary = args.customer ? `Udhaar Sale to ${args.customer}` : "Cash Sale";
      details = parts.join(", ") + (estTotal > 0 ? ` — Est. Total: ${DS.fmtINRDec(estTotal)}` : "");
    } else if (tool === "add_stock") {
      const existing = ST.findItem(S, args.item);
      summary = existing ? `Add Stock: ${existing.n}` : `Add New Product: ${args.item}`;
      details = `+${args.qty} pcs` + (args.price ? `, Price: ${DS.fmtINRDec(args.price)}` : existing ? `, Price: ${DS.fmtINRDec(existing.p)}` : "") + (args.expiry ? `, Expiry: ${args.expiry}` : "");
      if (!existing && !(Number(args.price) > 0)) warnings.push("Selling price required for a new product");
    } else if (tool === "add_udhaar") {
      const existing = ST.findCustomer(S, args.name);
      summary = `Add Udhaar: ${args.name}`;
      details = `${DS.fmtINR(args.amount)}` + (existing ? ` (Current due: ${DS.fmtINR(existing.balance)} → ${DS.fmtINR(existing.balance + Number(args.amount || 0))})` : " (New customer)") + (args.note ? ` · ${args.note}` : "");
    } else if (tool === "receive_payment") {
      const existing = ST.findCustomer(S, args.name);
      summary = `Receive Payment: ${args.name}`;
      if (!existing) {
        warnings.push(`No customer named "${args.name}" found`);
        details = `${DS.fmtINR(args.amount)}`;
      } else {
        const applied = Math.min(Number(args.amount) || 0, existing.balance);
        if (existing.balance <= 0) warnings.push(`${existing.n} has no pending udhaar`);
        details = `${DS.fmtINR(applied)} received (Balance: ${DS.fmtINR(existing.balance)} → ${DS.fmtINR(Math.max(0, existing.balance - applied))})` + (args.note ? ` · ${args.note}` : "");
      }
    }

    return {
      id: ST.uid("act"),
      tool,
      args,
      summary,
      details,
      warnings,
      selected: warnings.length === 0
    };
  }

  // Execute a confirmed action against live store state
  function executeConfirmedAction(S, action) {
    const ST = DS.store;
    const a = action.args || {};
    if (action.tool === "make_sale") {
      const bill = ST.createBill(S, {
        lines: a.lines,
        customer: a.customer || "",
        paymentType: a.customer ? "credit" : "cash"
      });
      return `✓ Created ${bill.billNo}: ${DS.fmtINRDec(bill.total)}${bill.customerName ? " (Udhaar: " + bill.customerName + ")" : " (Cash)"}`;
    }
    if (action.tool === "add_stock") {
      const it = ST.upsertStock(S, {
        item: a.item,
        qty: a.qty,
        price: a.price,
        expiry: a.expiry
      });
      return `✓ Added ${a.qty} ${it.n} (Now: ${it.q} pcs)`;
    }
    if (action.tool === "add_udhaar") {
      const res = ST.addUdhaar(S, a.name, a.amount, a.note || "Added via Sahayak AI");
      return `✓ Udhaar ${DS.fmtINR(res.entry.added)} for ${res.customer.n} (Due: ${DS.fmtINR(res.customer.balance)})`;
    }
    if (action.tool === "receive_payment") {
      const res = ST.receivePayment(S, a.name, a.amount, a.note || "Recorded via Sahayak AI");
      return `✓ Received ${DS.fmtINR(res.got)} from ${res.customer.n} (Remaining: ${DS.fmtINR(res.customer.balance)})`;
    }
    throw new Error("Unsupported AI action: " + action.tool);
  }

  // Client-side image compression for fast mobile notebook photo uploads
  function compressImageToBase64(file, maxDim) {
    maxDim = maxDim || 1280;
    return new Promise((resolve, reject) => {
      if (!file) return resolve(null);
      if (typeof FileReader === "undefined" || typeof Image === "undefined" || typeof document === "undefined") {
        return reject(new Error("Image processing unavailable in this environment."));
      }
      const reader = new FileReader();
      reader.onerror = () => reject(new Error("Could not read image file."));
      reader.onload = () => {
        const img = new Image();
        img.onerror = () => reject(new Error("Invalid image file."));
        img.onload = () => {
          let w = img.width;
          let h = img.height;
          if (w > maxDim || h > maxDim) {
            if (w >= h) { h = Math.round((h * maxDim) / w); w = maxDim; }
            else { w = Math.round((w * maxDim) / h); h = maxDim; }
          }
          const canvas = document.createElement("canvas");
          canvas.width = w;
          canvas.height = h;
          const c = canvas.getContext("2d");
          c.drawImage(img, 0, 0, w, h);
          const dataUrl = canvas.toDataURL("image/jpeg", 0.82);
          resolve({
            base64: dataUrl.split(",")[1],
            mimeType: "image/jpeg"
          });
        };
        img.src = reader.result;
      };
      reader.readAsDataURL(file);
    });
  }

  // Preserved window.claude Artifact tools (with confirmation gate on mutating actions!)
  function buildClaudeHostTools(ctx) {
    const makeTool = (name, description, props, required, run) => ({
      name,
      description,
      inputSchema: { type: "object", properties: props, required },
      execute: (args) => run(args)
    });

    const str = { type: "string" };
    const nr = { type: "number" };

    return [
      makeTool(
        "draft_message",
        "Prepare a WhatsApp message (supplier order or payment reminder) for the owner to review and send",
        { label: str, message: str, recipientName: str, recipientType: str },
        ["label", "message"],
        (a) => {
          ctx.onDraft({
            label: String(a.label || "Message"),
            message: String(a.message || ""),
            recipientName: String(a.recipientName || ""),
            recipientType: String(a.recipientType || "")
          });
          ctx.onLog("✓ Prepared draft: " + a.label);
          return "draft prepared for owner review";
        }
      ),
      makeTool(
        "check_shop",
        "Read inventory stock, sales summary and pending udhaar customers (no phone numbers)",
        {},
        [],
        () => {
          ctx.onLog("✓ Checked shop records");
          return buildPrivacySafeContext(ctx.getState());
        }
      ),
      makeTool(
        "make_sale",
        "Propose selling items (requires owner confirmation before saving); provide customer only if on credit",
        { lines: { type: "array", items: { type: "object", properties: { item: str, qty: nr }, required: ["item", "qty"] } }, customer: str },
        ["lines"],
        (a) => {
          ctx.onProposeAction(describeAction(ctx.getState(), "make_sale", a));
          return "Proposed for owner confirmation. Do not claim it is saved yet.";
        }
      ),
      makeTool(
        "add_stock",
        "Propose adding arrived stock (requires owner confirmation); price is needed for a new item",
        { item: str, qty: nr, price: nr, expiry: { type: "string", description: "YYYY-MM-DD" } },
        ["item", "qty"],
        (a) => {
          ctx.onProposeAction(describeAction(ctx.getState(), "add_stock", a));
          return "Proposed for owner confirmation. Do not claim it is saved yet.";
        }
      ),
      makeTool(
        "add_udhaar",
        "Propose adding credit a customer owes (requires owner confirmation)",
        { name: str, amount: nr, note: str },
        ["name", "amount"],
        (a) => {
          ctx.onProposeAction(describeAction(ctx.getState(), "add_udhaar", a));
          return "Proposed for owner confirmation. Do not claim it is saved yet.";
        }
      ),
      makeTool(
        "receive_payment",
        "Propose recording payment received from a customer (requires owner confirmation)",
        { name: str, amount: nr, note: str },
        ["name", "amount"],
        (a) => {
          ctx.onProposeAction(describeAction(ctx.getState(), "receive_payment", a));
          return "Proposed for owner confirmation. Do not claim it is saved yet.";
        }
      )
    ];
  }

  async function runViaBackend(task, photo, ctx, health) {
    const S = ctx.getState();
    const safeCtx = buildPrivacySafeContext(S);
    const headers = { "Content-Type": "application/json" };
    if (ctx.accessToken) headers["Authorization"] = `Bearer ${ctx.accessToken}`;

    const userText =
      `${task || "Extract and propose entries from this notebook photo."}\n\n` +
      `Current shop snapshot (no customer phone numbers): ${JSON.stringify(safeCtx)}`;
    const firstMsg = { role: "user", text: userText };
    if (photo) {
      const compressed = await compressImageToBase64(photo, 1280);
      if (compressed) {
        firstMsg.imageBase64 = compressed.base64;
        firstMsg.imageMimeType = compressed.mimeType;
      }
    }

    const messages = [firstMsg];
    const replies = [];
    const maxRounds = 4;

    for (let round = 0; round < maxRounds; round++) {
      const resp = await fetch(`${health.endpoint}/api/ai/run`, {
        method: "POST",
        headers,
        body: JSON.stringify({ lang: DS.lang(S), shopContext: safeCtx, messages })
      });
      const data = await resp.json().catch(() => ({}));
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || `Backend returned HTTP ${resp.status}`);
      }

      if (data.reply) replies.push(data.reply);
      const calls = Array.isArray(data.toolCalls) ? data.toolCalls : [];
      if (!calls.length) break;

      messages.push({
        role: "assistant",
        text: data.reply || "",
        toolCalls: calls,
        rawParts: data.rawParts,
        rawContent: data.rawContent
      });

      const toolResults = [];
      for (const tc of calls) {
        if (tc.name === "check_shop") {
          ctx.onLog("✓ Checked shop records (privacy-safe, no phone numbers sent)");
          toolResults.push({ id: tc.id, name: tc.name, result: buildPrivacySafeContext(ctx.getState()) });
        } else if (tc.name === "draft_message") {
          const a = tc.args || {};
          ctx.onDraft({
            label: String(a.label || "WhatsApp Draft"),
            message: String(a.message || ""),
            recipientName: String(a.recipientName || ""),
            recipientType: String(a.recipientType || "")
          });
          ctx.onLog("✓ Prepared WhatsApp draft: " + (a.label || "Message"));
          toolResults.push({ id: tc.id, name: tc.name, result: { status: "draft_ready_for_manual_review" } });
        } else if (MUTATING_TOOLS.has(tc.name)) {
          const proposal = describeAction(ctx.getState(), tc.name, tc.args || {});
          ctx.onProposeAction(proposal);
          ctx.onLog("⏳ Awaiting confirmation: " + proposal.summary);
          toolResults.push({
            id: tc.id,
            name: tc.name,
            result: { status: "awaiting_owner_confirmation", note: "Do not claim this action is already saved." }
          });
        } else {
          toolResults.push({ id: tc.id, name: tc.name, result: { error: "Unknown tool" } });
        }
      }
      messages.push({ role: "tool", results: toolResults });
    }

    return {
      ok: true,
      unavailable: false,
      provider: health.provider,
      model: health.model,
      text: replies.join("\n\n").trim() || "Review the proposed actions below."
    };
  }

  async function runTask(task, photo, ctx) {
    // 1. Preserve existing Claude Artifact host compatibility
    if (claudeSample) {
      const opts = { tools: buildClaudeHostTools(ctx) };
      if (photo) opts.images = [photo];
      const prompt =
        `You are the assistant of an Indian kirana shop owner. Carry out the task with the tools. ` +
        `Check the shop first. Today is ${DS.store.todayStr()}. Warn about items that are expired or expiring soon. ` +
        `Never invent numbers or names; ask if unclear. Mutating actions wait for owner confirmation. Reply in the owner's language, short plain text.\n` +
        `Task: ${task || "Record the entries in this notebook photo"}`;
      const res = await claudeSample(prompt, opts);
      return { ok: true, unavailable: false, provider: "claude_artifact", text: res && res.text ? res.text : "Done." };
    }

    // 2. Otherwise check secure backend proxy honestly
    const health = await checkBackendHealth(ctx.getState());
    if (health.mode === "backend_ready") {
      return runViaBackend(task, photo, ctx, health);
    }

    if (health.mode === "backend_no_key") {
      return {
        ok: false,
        unavailable: true,
        text: `AI backend is running at ${health.endpoint}, but the server API key for ${health.provider} is not configured. Copy server/.env.example to server/.env and add your key. All Billing, Stock, Udhaar, WhatsApp, and Reports features continue working offline.`
      };
    }

    return {
      ok: false,
      unavailable: true,
      text: `AI backend is offline (tried ${health.endpoint}). Start the local proxy with "npm start" inside the server/ folder and configure server/.env. All non-AI shop features work completely offline.`
    };
  }

  DS.ai = {
    MUTATING_TOOLS,
    resolveEndpoint,
    checkBackendHealth,
    getLastHealth,
    isAvailable,
    speakText,
    buildMorningBriefing,
    buildPrivacySafeContext,
    describeAction,
    executeConfirmedAction,
    compressImageToBase64,
    runTask
  };
})(typeof window !== "undefined" ? window : globalThis);
