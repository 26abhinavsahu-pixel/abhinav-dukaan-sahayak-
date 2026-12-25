/* Dukaan Sahayak - State Store, Safe Migration, Ledger, Inventory & Reports */
(function (root) {
  "use strict";
  const DS = (root.DS = root.DS || {});

  const STORAGE_KEY = "sahayak";
  const DAY = 864e5;
  const SCHEMA_VERSION = 2;

  const CATEGORIES = [
    "Grains & Staples",
    "Dairy & Bakery",
    "Snacks & Noodles",
    "Beverages",
    "Spices & Oil",
    "Personal Care",
    "Household",
    "General"
  ];

  DS.STORAGE_KEY = STORAGE_KEY;
  DS.DAY = DAY;
  DS.CATEGORIES = CATEGORIES;

  let uidCounter = 0;
  function uid(prefix) {
    uidCounter += 1;
    return `${prefix}_${Date.now().toString(36)}_${uidCounter.toString(36)}_${Math.random().toString(36).slice(2, 6)}`;
  }

  function todayStr(ts) {
    return new Date(ts || Date.now()).toDateString();
  }

  function isoDate(ts) {
    const d = new Date(ts || Date.now());
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, "0");
    const day = String(d.getDate()).padStart(2, "0");
    return `${y}-${m}-${day}`;
  }

  function normName(s) {
    return String(s || "").trim().toLowerCase();
  }

  function round2(n) {
    return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
  }

  function assertPos(v, label) {
    const n = Number(v);
    if (!Number.isFinite(n) || n <= 0) {
      throw new Error(`${label || "Number"} must be greater than 0`);
    }
    return round2(n);
  }

  function assertNonNeg(v, label) {
    const n = Number(v);
    if (!Number.isFinite(n) || n < 0) {
      throw new Error(`${label || "Number"} cannot be negative`);
    }
    return round2(n);
  }

  // Indian mobile number normalization -> returns "91XXXXXXXXXX" or "" if empty/invalid
  function normalizePhone(raw) {
    const cleaned = String(raw || "").replace(/[^\d+]/g, "");
    if (!cleaned) return "";
    let digits = cleaned.replace(/\D/g, "");
    if (digits.length === 10 && /^[6-9]/.test(digits)) {
      return "91" + digits;
    }
    if (digits.length === 11 && digits.startsWith("0") && /^[6-9]/.test(digits.slice(1))) {
      return "91" + digits.slice(1);
    }
    if (digits.length === 12 && digits.startsWith("91") && /^[6-9]/.test(digits.slice(2))) {
      return digits;
    }
    if (digits.length >= 10 && digits.length <= 15) {
      return digits;
    }
    return "";
  }

  function isValidPhone(raw) {
    return Boolean(normalizePhone(raw));
  }

  function formatPhoneDisplay(raw) {
    const n = normalizePhone(raw);
    if (!n) return "";
    if (n.length === 12 && n.startsWith("91")) {
      return `+91 ${n.slice(2, 7)} ${n.slice(7)}`;
    }
    return `+${n}`;
  }

  function defaultSettings() {
    return {
      shopName: "Dukaan Sahayak",
      shopPhone: "",
      upiId: "",
      reminderLang: "hg", // hg | hi | en
      whatsappMode: "click_to_chat", // future: "cloud_api"
      supplierPhone: "",
      defaultMinQty: 4,
      billSeq: 0,
      lastBillDate: "",
      aiEndpoint: "" // empty -> auto-detect same-origin or http://localhost:3001 (NO API keys in browser)
    };
  }

  function guessCategory(name) {
    const s = normName(name);
    if (/atta|rice|chawal|dal|sugar|chini|salt|namak|wheat|flour|besan|poha/.test(s)) return "Grains & Staples";
    if (/milk|doodh|curd|dahi|paneer|butter|bread|pav|egg/.test(s)) return "Dairy & Bakery";
    if (/maggi|noodle|chips|biscuit|parle|namkeen|chocolate|snack/.test(s)) return "Snacks & Noodles";
    if (/tea|chai|coffee|juice|cola|pepsi|drink|water/.test(s)) return "Beverages";
    if (/oil|tel|ghee|masala|spice|haldi|mirch|jeera/.test(s)) return "Spices & Oil";
    if (/soap|shampoo|paste|colgate|cream|oil hair|dettol/.test(s)) return "Personal Care";
    if (/surf|detergent|vim|phenyl|harpic|match/.test(s)) return "Household";
    return "General";
  }

  function freshState() {
    const now = Date.now();
    const items = [
      { n: "Atta 5kg", q: 4, p: 260, category: "Grains & Staples", minQty: 4 },
      { n: "Milk", q: 12, p: 34, category: "Dairy & Bakery", minQty: 5 },
      { n: "Maggi", q: 40, p: 14, category: "Snacks & Noodles", minQty: 10 },
      { n: "Sugar 1kg", q: 3, p: 48, category: "Grains & Staples", minQty: 5 },
      { n: "Bread", q: 5, p: 45, category: "Dairy & Bakery", minQty: 4 },
      { n: "Tea 250g", q: 9, p: 120, category: "Beverages", minQty: 4 }
    ].map((x) => ({
      id: uid("itm"),
      n: x.n,
      q: x.q,
      p: x.p,
      cost: null,
      e: "",
      category: x.category,
      minQty: x.minQty,
      barcode: "",
      updatedAt: now
    }));

    const rameshId = uid("cust");
    const sunitaId = uid("cust");
    const customers = [
      { id: rameshId, n: "Ramesh", phone: "", balance: 450, totalBorrowed: 450, totalPaid: 0, createdAt: now, oldestPendingAt: now, lastRemindedAt: null, consentOptIn: false },
      { id: sunitaId, n: "Sunita", phone: "", balance: 180, totalBorrowed: 180, totalPaid: 0, createdAt: now, oldestPendingAt: now, lastRemindedAt: null, consentOptIn: false }
    ];
    const ledger = [
      { id: uid("ldg"), customerId: rameshId, customerName: "Ramesh", t: now, type: "credit", added: 450, paid: 0, balance: 450, note: "Opening balance", billNo: "" },
      { id: uid("ldg"), customerId: sunitaId, customerName: "Sunita", t: now, type: "credit", added: 180, paid: 0, balance: 180, note: "Opening balance", billNo: "" }
    ];

    return {
      schemaVersion: SCHEMA_VERSION,
      items,
      sales: [],
      bills: [],
      dues: customers.map((c) => ({ n: c.n, a: c.balance, t: c.oldestPendingAt })),
      customers,
      ledger,
      stockLog: [],
      suppliers: [],
      purchases: [],
      settings: defaultSettings(),
      hi: true,
      lang: "hi",
      got: 0,
      saved: 0
    };
  }

  // Non-destructive migration for legacy v1 "sahayak" data and v2 backups
  function migrateState(raw) {
    if (!raw || typeof raw !== "object") return freshState();
    const isLegacy = !raw.schemaVersion || raw.schemaVersion < SCHEMA_VERSION;
    const now = Date.now();

    const s = {
      schemaVersion: SCHEMA_VERSION,
      items: [],
      sales: [],
      bills: [],
      dues: [],
      customers: [],
      ledger: [],
      stockLog: [],
      suppliers: [],
      purchases: [],
      settings: Object.assign(defaultSettings(), raw.settings && typeof raw.settings === "object" ? raw.settings : {}),
      hi: raw.hi === undefined ? true : Boolean(raw.hi),
      lang: raw.lang === "en" || raw.lang === "hi" || raw.lang === "hg" ? raw.lang : raw.hi === false ? "en" : "hi",
      got: Number.isFinite(Number(raw.got)) && Number(raw.got) >= 0 ? round2(Number(raw.got)) : 0,
      saved: Number.isFinite(Number(raw.saved)) && Number(raw.saved) >= 0 ? round2(Number(raw.saved)) : 0
    };

    // Items
    const itemByName = new Map();
    if (Array.isArray(raw.items)) {
      raw.items.forEach((it) => {
        if (!it || typeof it !== "object" || !String(it.n || "").trim()) return;
        const name = String(it.n).trim();
        const q = Number.isFinite(Number(it.q)) && Number(it.q) >= 0 ? round2(Number(it.q)) : 0;
        const p = Number.isFinite(Number(it.p)) && Number(it.p) > 0 ? round2(Number(it.p)) : 0;
        const costRaw = it.cost === "" || it.cost === null || it.cost === undefined ? null : Number(it.cost);
        const cost = costRaw !== null && Number.isFinite(costRaw) && costRaw >= 0 ? round2(costRaw) : null;
        const minQtyRaw = Number(it.minQty);
        const minQty = Number.isFinite(minQtyRaw) && minQtyRaw >= 0 ? Math.floor(minQtyRaw) : s.settings.defaultMinQty;
        const migrated = {
          id: it.id ? String(it.id) : uid("itm"),
          n: name,
          q,
          p,
          cost,
          e: typeof it.e === "string" ? it.e : "",
          category: typeof it.category === "string" && it.category.trim() ? it.category.trim() : guessCategory(name),
          minQty,
          barcode: typeof it.barcode === "string" ? it.barcode.trim() : "",
          updatedAt: Number.isFinite(Number(it.updatedAt)) ? Number(it.updatedAt) : now
        };
        s.items.push(migrated);
        itemByName.set(normName(name), migrated);
      });
    }

    // Sales
    if (Array.isArray(raw.sales)) {
      raw.sales.forEach((sl) => {
        if (!sl || typeof sl !== "object" || !String(sl.n || "").trim()) return;
        const name = String(sl.n).trim();
        const t = Number.isFinite(Number(sl.t)) ? Number(sl.t) : now;
        const q = Number.isFinite(Number(sl.q)) && Number(sl.q) > 0 ? round2(Number(sl.q)) : 0;
        const a = Number.isFinite(Number(sl.a)) && Number(sl.a) >= 0 ? round2(Number(sl.a)) : 0;
        const matched = itemByName.get(normName(name));
        const costRaw = sl.cost === "" || sl.cost === null || sl.cost === undefined ? null : Number(sl.cost);
        s.sales.push({
          id: sl.id ? String(sl.id) : uid("sl"),
          itemId: sl.itemId ? String(sl.itemId) : matched ? matched.id : "",
          n: name,
          q,
          a,
          cost: costRaw !== null && Number.isFinite(costRaw) && costRaw >= 0 ? round2(costRaw) : null,
          paymentType: sl.paymentType === "credit" ? "credit" : "cash",
          customerName: typeof sl.customerName === "string" ? sl.customerName : "",
          billNo: typeof sl.billNo === "string" ? sl.billNo : "",
          d: typeof sl.d === "string" && sl.d ? sl.d : todayStr(t),
          t
        });
      });
    }

    // Bills
    if (Array.isArray(raw.bills)) {
      raw.bills.forEach((b) => {
        if (!b || typeof b !== "object" || !Array.isArray(b.lines)) return;
        s.bills.push({
          id: b.id ? String(b.id) : uid("bl"),
          billNo: String(b.billNo || "DS-LEGACY"),
          t: Number.isFinite(Number(b.t)) ? Number(b.t) : now,
          d: typeof b.d === "string" && b.d ? b.d : todayStr(b.t || now),
          lines: b.lines,
          subtotal: round2(Number(b.subtotal) || Number(b.total) || 0),
          discount: round2(Number(b.discount) || 0),
          discountType: b.discountType === "percent" ? "percent" : "flat",
          discountInput: round2(Number(b.discountInput) || 0),
          total: round2(Number(b.total) || 0),
          paymentType: b.paymentType === "credit" ? "credit" : "cash",
          customerId: b.customerId ? String(b.customerId) : "",
          customerName: typeof b.customerName === "string" ? b.customerName : ""
        });
      });
    }

    // Customers (prefer raw.customers, merge any missing legacy raw.dues safely)
    const custByName = new Map();
    if (Array.isArray(raw.customers)) {
      raw.customers.forEach((c) => {
        if (!c || typeof c !== "object" || !String(c.n || "").trim()) return;
        const name = String(c.n).trim();
        const balance = Number.isFinite(Number(c.balance)) && Number(c.balance) >= 0 ? round2(Number(c.balance)) : 0;
        const totalBorrowed = Number.isFinite(Number(c.totalBorrowed)) && Number(c.totalBorrowed) >= 0 ? round2(Number(c.totalBorrowed)) : balance;
        const totalPaid = Number.isFinite(Number(c.totalPaid)) && Number(c.totalPaid) >= 0 ? round2(Number(c.totalPaid)) : 0;
        const obj = {
          id: c.id ? String(c.id) : uid("cust"),
          n: name,
          phone: c.phone ? normalizePhone(c.phone) : "",
          balance,
          totalBorrowed,
          totalPaid,
          createdAt: Number.isFinite(Number(c.createdAt)) ? Number(c.createdAt) : now,
          oldestPendingAt: balance > 0 ? (Number.isFinite(Number(c.oldestPendingAt)) ? Number(c.oldestPendingAt) : now) : null,
          lastRemindedAt: Number.isFinite(Number(c.lastRemindedAt)) ? Number(c.lastRemindedAt) : null,
          consentOptIn: Boolean(c.consentOptIn)
        };
        s.customers.push(obj);
        custByName.set(normName(name), obj);
      });
    }

    // Merge legacy dues
    if (Array.isArray(raw.dues)) {
      raw.dues.forEach((d) => {
        if (!d || typeof d !== "object" || !String(d.n || "").trim()) return;
        const name = String(d.n).trim();
        const a = Number.isFinite(Number(d.a)) && Number(d.a) > 0 ? round2(Number(d.a)) : 0;
        const t = Number.isFinite(Number(d.t)) ? Number(d.t) : now;
        const key = normName(name);
        if (!custByName.has(key)) {
          const obj = {
            id: uid("cust"),
            n: name,
            phone: "",
            balance: a,
            totalBorrowed: a,
            totalPaid: 0,
            createdAt: t,
            oldestPendingAt: a > 0 ? t : null,
            lastRemindedAt: null,
            consentOptIn: false
          };
          s.customers.push(obj);
          custByName.set(key, obj);
        }
      });
    }

    // Ledger
    if (Array.isArray(raw.ledger)) {
      raw.ledger.forEach((l) => {
        if (!l || typeof l !== "object") return;
        s.ledger.push({
          id: l.id ? String(l.id) : uid("ldg"),
          customerId: String(l.customerId || ""),
          customerName: String(l.customerName || ""),
          t: Number.isFinite(Number(l.t)) ? Number(l.t) : now,
          type: l.type === "payment" ? "payment" : "credit",
          added: round2(Number(l.added) || 0),
          paid: round2(Number(l.paid) || 0),
          balance: round2(Number(l.balance) || 0),
          note: String(l.note || ""),
          billNo: String(l.billNo || "")
        });
      });
    } else if (isLegacy && s.customers.length > 0) {
      // Create opening balance ledger records for migrated legacy dues
      s.customers.forEach((c) => {
        if (c.balance > 0) {
          s.ledger.push({
            id: uid("ldg"),
            customerId: c.id,
            customerName: c.n,
            t: c.oldestPendingAt || c.createdAt || now,
            type: "credit",
            added: c.balance,
            paid: 0,
            balance: c.balance,
            note: "Migrated opening balance",
            billNo: ""
          });
        }
      });
    }

    // Stock log
    if (Array.isArray(raw.stockLog)) {
      s.stockLog = raw.stockLog.filter((x) => x && typeof x === "object").slice(-1000);
    }

    // Suppliers & Purchases
    if (Array.isArray(raw.suppliers)) {
      s.suppliers = raw.suppliers
        .filter((x) => x && typeof x === "object" && String(x.n || "").trim())
        .map((x) => ({
          id: x.id ? String(x.id) : uid("sup"),
          n: String(x.n).trim(),
          phone: x.phone ? normalizePhone(x.phone) : "",
          categories: String(x.categories || ""),
          note: String(x.note || ""),
          createdAt: Number.isFinite(Number(x.createdAt)) ? Number(x.createdAt) : now
        }));
    }
    if (Array.isArray(raw.purchases)) {
      s.purchases = raw.purchases.filter((x) => x && typeof x === "object").slice(-1000);
    }

    // Keep legacy dues mirror synchronized
    syncLegacyDues(s);
    return s;
  }

  function syncLegacyDues(S) {
    S.dues = S.customers
      .filter((c) => c.balance > 0.004)
      .map((c) => ({
        n: c.n,
        a: round2(c.balance),
        t: c.oldestPendingAt || c.createdAt || Date.now()
      }));
  }

  function loadState() {
    try {
      const rawStr = root.localStorage && root.localStorage.getItem(STORAGE_KEY);
      if (!rawStr) return freshState();
      const parsed = JSON.parse(rawStr);
      return migrateState(parsed);
    } catch (err) {
      return freshState();
    }
  }

  function saveState(S) {
    try {
      syncLegacyDues(S);
      if (root.localStorage) {
        root.localStorage.setItem(STORAGE_KEY, JSON.stringify(S));
      }
      return true;
    } catch (err) {
      return false;
    }
  }

  // Expiry & velocity helpers
  function daysLeft(it) {
    if (!it || !it.e) return 999;
    const todayIso = isoDate();
    const diff = Date.parse(it.e) - Date.parse(todayIso);
    if (!Number.isFinite(diff)) return 999;
    return Math.round(diff / DAY);
  }

  function isExpired(it) {
    return Boolean(it && it.e && daysLeft(it) < 0);
  }

  function isExpiringSoon(it) {
    return Boolean(it && it.e && it.q > 0 && daysLeft(it) >= 0 && daysLeft(it) <= 3);
  }

  function isLowStock(S, it) {
    const threshold = it && Number.isFinite(Number(it.minQty)) ? Number(it.minQty) : (S.settings.defaultMinQty || 4);
    return Boolean(it && it.q <= threshold);
  }

  function runwayDays(S, it) {
    const cutoff = Date.now() - 7 * DAY;
    const sold7 = S.sales
      .filter((x) => (x.itemId ? x.itemId === it.id : normName(x.n) === normName(it.n)) && x.t > cutoff)
      .reduce((sum, x) => sum + (Number(x.q) || 0), 0);
    const rate = sold7 / 7;
    return rate > 0 ? Math.floor(it.q / rate) : 999;
  }

  function dueAge(ts) {
    if (!ts) return 0;
    return Math.max(0, Math.floor((Date.now() - ts) / DAY));
  }

  function findItem(S, nameOrId) {
    const q = normName(nameOrId);
    return S.items.find((i) => i.id === nameOrId || normName(i.n) === q) || null;
  }

  function findItemByBarcode(S, code) {
    const c = String(code || "").trim();
    if (!c) return null;
    return S.items.find((i) => i.barcode && i.barcode === c) || null;
  }

  function findCustomer(S, nameOrId) {
    const q = normName(nameOrId);
    return S.customers.find((c) => c.id === nameOrId || normName(c.n) === q) || null;
  }

  function findSupplier(S, nameOrId) {
    const q = normName(nameOrId);
    return S.suppliers.find((s) => s.id === nameOrId || normName(s.n) === q) || null;
  }

  function logStockChange(S, it, delta, type, note) {
    S.stockLog.unshift({
      id: uid("stl"),
      itemId: it.id,
      itemName: it.n,
      delta: round2(delta),
      balanceAfter: round2(it.q),
      type, // add | sale | edit | delete | purchase | adjust
      note: String(note || ""),
      t: Date.now()
    });
    if (S.stockLog.length > 1000) S.stockLog.length = 1000;
  }

  function nextBillNo(S) {
    const d = isoDate().replace(/-/g, "");
    if (S.settings.lastBillDate !== d) {
      S.settings.lastBillDate = d;
      S.settings.billSeq = 0;
    }
    S.settings.billSeq += 1;
    return `DS-${d}-${String(S.settings.billSeq).padStart(3, "0")}`;
  }

  // Deduplication cache for accidental double submits
  const recentRequestIds = new Map();
  function checkRequestId(reqId) {
    if (!reqId) return false;
    const now = Date.now();
    for (const [k, t] of recentRequestIds.entries()) {
      if (now - t > 60000) recentRequestIds.delete(k);
    }
    if (recentRequestIds.has(reqId)) return true;
    recentRequestIds.set(reqId, now);
    return false;
  }

  // Inventory actions
  function upsertStock(S, data) {
    const name = String(data.n || data.item || "").trim();
    if (!name) throw new Error("Product name is required");
    const isEdit = Boolean(data.id);

    if (isEdit) {
      const it = S.items.find((x) => x.id === data.id);
      if (!it) throw new Error("Product not found");
      const conflict = S.items.find((x) => x.id !== it.id && normName(x.n) === normName(name));
      if (conflict) throw new Error(`Another product named "${name}" already exists`);
      const q = assertNonNeg(data.q, "Quantity");
      const p = assertPos(data.p, "Selling price");
      const costRaw = data.cost === "" || data.cost === null || data.cost === undefined ? null : assertNonNeg(data.cost, "Purchase price");
      const minQty = data.minQty === "" || data.minQty === null || data.minQty === undefined ? it.minQty : Math.floor(assertNonNeg(data.minQty, "Min stock"));
      const oldQ = it.q;
      const oldName = it.n;

      it.n = name;
      it.q = q;
      it.p = p;
      it.cost = costRaw;
      it.e = typeof data.e === "string" ? data.e.trim() : "";
      it.category = String(data.category || "").trim() || guessCategory(name);
      it.minQty = minQty;
      it.barcode = String(data.barcode || "").trim();
      it.updatedAt = Date.now();

      // Keep sales item display name consistent if renamed (itemId already keeps links)
      const delta = round2(q - oldQ);
      if (delta !== 0 || oldName !== name) {
        logStockChange(S, it, delta, "edit", oldName !== name ? `Renamed from ${oldName}` : (data.note || "Manual edit"));
      }
      return it;
    }

    // Adding stock (merge into existing item if name matches)
    const existing = findItem(S, name);
    const qty = assertPos(data.q !== undefined ? data.q : data.qty, "Quantity");
    if (existing) {
      const oldQ = existing.q;
      existing.q = round2(existing.q + qty);
      if (data.p !== undefined && data.p !== "" && Number(data.p) > 0) existing.p = assertPos(data.p, "Selling price");
      if (data.price !== undefined && data.price !== "" && Number(data.price) > 0) existing.p = assertPos(data.price, "Selling price");
      if (data.cost !== undefined && data.cost !== "" && data.cost !== null) existing.cost = assertNonNeg(data.cost, "Purchase price");
      if (data.e || data.expiry) existing.e = String(data.e || data.expiry).trim();
      if (data.category) existing.category = String(data.category).trim();
      if (data.minQty !== undefined && data.minQty !== "") existing.minQty = Math.floor(assertNonNeg(data.minQty, "Min stock"));
      if (data.barcode) existing.barcode = String(data.barcode).trim();
      existing.updatedAt = Date.now();
      logStockChange(S, existing, qty, data.logType || "add", data.note || `Added stock (${oldQ} → ${existing.q})`);
      return existing;
    }

    const price = assertPos(data.p !== undefined ? data.p : data.price, "Selling price");
    const costRaw = data.cost === "" || data.cost === null || data.cost === undefined ? null : assertNonNeg(data.cost, "Purchase price");
    const minQty = data.minQty === "" || data.minQty === null || data.minQty === undefined ? S.settings.defaultMinQty : Math.floor(assertNonNeg(data.minQty, "Min stock"));
    const created = {
      id: uid("itm"),
      n: name,
      q: qty,
      p: price,
      cost: costRaw,
      e: String(data.e || data.expiry || "").trim(),
      category: String(data.category || "").trim() || guessCategory(name),
      minQty,
      barcode: String(data.barcode || "").trim(),
      updatedAt: Date.now()
    };
    S.items.push(created);
    logStockChange(S, created, qty, data.logType || "add", data.note || "New product added");
    return created;
  }

  function deleteItem(S, itemId) {
    const it = findItem(S, itemId);
    if (!it) throw new Error("Product not found");
    logStockChange(S, it, -it.q, "delete", "Product removed");
    S.items = S.items.filter((x) => x.id !== it.id);
    return it;
  }

  // Customers & Udhaar ledger
  function upsertCustomer(S, data) {
    const name = String(data.n || data.name || "").trim();
    if (!name) throw new Error("Customer name is required");
    const rawPhone = String(data.phone || "").trim();
    let phone = "";
    if (rawPhone) {
      phone = normalizePhone(rawPhone);
      if (!phone) throw new Error("Enter a valid mobile number (e.g. 9876543210 or +919876543210)");
    }

    if (data.id) {
      const c = S.customers.find((x) => x.id === data.id);
      if (!c) throw new Error("Customer not found");
      const conflict = S.customers.find((x) => x.id !== c.id && normName(x.n) === normName(name));
      if (conflict) throw new Error(`Customer "${name}" already exists`);
      c.n = name;
      c.phone = phone;
      if (data.consentOptIn !== undefined) c.consentOptIn = Boolean(data.consentOptIn);
      syncLegacyDues(S);
      return c;
    }

    const existing = findCustomer(S, name);
    if (existing) {
      if (phone) existing.phone = phone;
      return existing;
    }
    const created = {
      id: uid("cust"),
      n: name,
      phone,
      balance: 0,
      totalBorrowed: 0,
      totalPaid: 0,
      createdAt: Date.now(),
      oldestPendingAt: null,
      lastRemindedAt: null,
      consentOptIn: Boolean(data.consentOptIn)
    };
    S.customers.push(created);
    syncLegacyDues(S);
    return created;
  }

  function deleteCustomer(S, customerId) {
    const c = findCustomer(S, customerId);
    if (!c) throw new Error("Customer not found");
    if (c.balance > 0.004) throw new Error("Cannot delete a customer with pending udhaar balance");
    S.customers = S.customers.filter((x) => x.id !== c.id);
    syncLegacyDues(S);
    return c;
  }

  function addUdhaar(S, nameOrId, amount, note, opts) {
    opts = opts || {};
    if (checkRequestId(opts.requestId)) return null;
    const amt = assertPos(amount, "Amount");
    let c = findCustomer(S, nameOrId);
    if (!c) {
      c = upsertCustomer(S, { n: String(nameOrId || "").trim(), phone: opts.phone || "" });
    }
    const now = Date.now();
    if (c.balance <= 0.004) c.oldestPendingAt = now;
    c.balance = round2(c.balance + amt);
    c.totalBorrowed = round2(c.totalBorrowed + amt);
    const entry = {
      id: uid("ldg"),
      customerId: c.id,
      customerName: c.n,
      t: now,
      type: "credit",
      added: amt,
      paid: 0,
      balance: c.balance,
      note: String(note || "Udhaar added").trim(),
      billNo: String(opts.billNo || "")
    };
    S.ledger.unshift(entry);
    syncLegacyDues(S);
    return { customer: c, entry };
  }

  function receivePayment(S, nameOrId, amount, note, opts) {
    opts = opts || {};
    if (checkRequestId(opts.requestId)) return null;
    const c = findCustomer(S, nameOrId);
    if (!c) throw new Error(`No customer found for "${nameOrId}"`);
    if (c.balance <= 0.004) throw new Error(`${c.n} has no pending udhaar`);
    const amt = assertPos(amount, "Payment amount");
    const got = round2(Math.min(amt, c.balance));
    const now = Date.now();

    c.balance = round2(Math.max(0, c.balance - got));
    c.totalPaid = round2(c.totalPaid + got);
    if (c.balance <= 0.004) {
      c.balance = 0;
      c.oldestPendingAt = null;
    }
    S.got = round2((S.got || 0) + got);

    const entry = {
      id: uid("ldg"),
      customerId: c.id,
      customerName: c.n,
      t: now,
      type: "payment",
      added: 0,
      paid: got,
      balance: c.balance,
      note: String(note || (c.balance === 0 ? "Full payment received" : "Partial payment received")).trim(),
      billNo: ""
    };
    S.ledger.unshift(entry);
    syncLegacyDues(S);
    return { customer: c, entry, got, overpaid: round2(Math.max(0, amt - got)) };
  }

  // Billing / Sale
  function createBill(S, opts) {
    if (checkRequestId(opts.requestId)) return null;
    const rawLines = opts.lines || [];
    if (!rawLines.length) throw new Error("Add at least one item to the bill");

    const resolved = rawLines.map((l) => {
      const it = findItem(S, l.itemId || l.item);
      if (!it) throw new Error(`No item called "${l.item || l.itemId}"`);
      const q = assertPos(l.qty, `Quantity for ${it.n}`);
      if (isExpired(it)) throw new Error(`${it.n} is expired (${it.e}). Do not sell it.`);
      if (q > it.q) throw new Error(`Only ${it.q} ${it.n} in stock`);
      return { it, q };
    });

    // Check aggregate duplicate lines against stock
    const qtyById = new Map();
    for (const r of resolved) {
      const totalQ = round2((qtyById.get(r.it.id) || 0) + r.q);
      if (totalQ > r.it.q) throw new Error(`Only ${r.it.q} ${r.it.n} in stock`);
      qtyById.set(r.it.id, totalQ);
    }

    const subtotal = round2(resolved.reduce((sum, r) => sum + r.q * r.it.p, 0));
    const discountType = opts.discountType === "percent" ? "percent" : "flat";
    const discountInput = opts.discountInput ? assertNonNeg(opts.discountInput, "Discount") : 0;
    let discount = discountType === "percent" ? round2((subtotal * Math.min(100, discountInput)) / 100) : round2(discountInput);
    if (discount > subtotal) discount = subtotal;
    const total = round2(Math.max(0, subtotal - discount));

    const paymentType = opts.customer || opts.paymentType === "credit" ? "credit" : "cash";
    let customerObj = null;
    if (paymentType === "credit") {
      const cRef = opts.customerId || opts.customer;
      if (!String(cRef || "").trim()) throw new Error("Select or enter a customer name for udhaar");
      customerObj = findCustomer(S, cRef);
      if (!customerObj) {
        customerObj = upsertCustomer(S, { n: String(cRef).trim() });
      }
    }

    const now = Date.now();
    const dStr = todayStr(now);
    const billNo = nextBillNo(S);
    const billLines = [];
    const ratio = subtotal > 0 ? total / subtotal : 1;

    resolved.forEach(({ it, q }) => {
      const lineSub = round2(q * it.p);
      const lineNet = round2(lineSub * ratio);
      const costUnit = it.cost !== null && it.cost !== undefined && Number.isFinite(Number(it.cost)) ? Number(it.cost) : null;
      it.q = round2(it.q - q);
      it.updatedAt = now;
      if (isExpiringSoon(it) || (it.e && daysLeft(it) >= 0 && daysLeft(it) <= 3)) {
        S.saved = round2((S.saved || 0) + lineNet);
      }
      logStockChange(S, it, -q, "sale", `Sold on ${billNo}`);
      S.sales.push({
        id: uid("sl"),
        itemId: it.id,
        n: it.n,
        q,
        a: lineNet,
        cost: costUnit,
        paymentType,
        customerName: customerObj ? customerObj.n : "",
        billNo,
        d: dStr,
        t: now
      });
      billLines.push({ itemId: it.id, n: it.n, q, p: it.p, cost: costUnit, amount: lineSub });
    });

    const bill = {
      id: uid("bl"),
      billNo,
      t: now,
      d: dStr,
      lines: billLines,
      subtotal,
      discount,
      discountType,
      discountInput,
      total,
      paymentType,
      customerId: customerObj ? customerObj.id : "",
      customerName: customerObj ? customerObj.n : ""
    };
    S.bills.unshift(bill);
    if (S.bills.length > 2000) S.bills.length = 2000;

    if (customerObj && total > 0) {
      addUdhaar(S, customerObj.id, total, `Bill ${billNo}`, { billNo });
    }

    return bill;
  }

  // Suppliers & Purchases
  function upsertSupplier(S, data) {
    const name = String(data.n || "").trim();
    if (!name) throw new Error("Supplier name is required");
    const rawPhone = String(data.phone || "").trim();
    let phone = "";
    if (rawPhone) {
      phone = normalizePhone(rawPhone);
      if (!phone) throw new Error("Enter a valid supplier mobile number");
    }
    if (data.id) {
      const sup = S.suppliers.find((x) => x.id === data.id);
      if (!sup) throw new Error("Supplier not found");
      sup.n = name;
      sup.phone = phone;
      sup.categories = String(data.categories || "").trim();
      sup.note = String(data.note || "").trim();
      return sup;
    }
    const created = {
      id: uid("sup"),
      n: name,
      phone,
      categories: String(data.categories || "").trim(),
      note: String(data.note || "").trim(),
      createdAt: Date.now()
    };
    S.suppliers.push(created);
    return created;
  }

  function deleteSupplier(S, id) {
    S.suppliers = S.suppliers.filter((x) => x.id !== id);
  }

  function recordPurchase(S, data) {
    const itemName = String(data.itemName || "").trim();
    if (!itemName) throw new Error("Item name is required");
    const qty = assertPos(data.qty, "Quantity");
    const unitCost = assertPos(data.unitCost, "Purchase cost per unit");
    const sup = data.supplierId ? findSupplier(S, data.supplierId) : null;
    const it = upsertStock(S, {
      n: itemName,
      q: qty,
      cost: unitCost,
      p: data.sellingPrice ? data.sellingPrice : undefined,
      e: data.expiry || undefined,
      logType: "purchase",
      note: sup ? `Purchase from ${sup.n}` : "Supplier purchase"
    });
    const rec = {
      id: uid("pur"),
      supplierId: sup ? sup.id : "",
      supplierName: sup ? sup.n : String(data.supplierName || "General Supplier"),
      itemId: it.id,
      itemName: it.n,
      qty,
      unitCost,
      total: round2(qty * unitCost),
      note: String(data.note || "").trim(),
      t: Date.now()
    };
    S.purchases.unshift(rec);
    if (S.purchases.length > 1000) S.purchases.length = 1000;
    return rec;
  }

  // Dashboard plan
  function getPlan(S) {
    const order = S.items
      .filter((i) => isLowStock(S, i) || runwayDays(S, i) <= 3)
      .map((i) => {
        const min = Number.isFinite(Number(i.minQty)) ? Number(i.minQty) : 4;
        const suggested = Math.max(1, Math.ceil(min * 2 - i.q));
        return { item: i, suggested, daysLeftStock: runwayDays(S, i) };
      });
    const first = S.items.filter((i) => i.q > 0 && isExpiringSoon(i)).sort((a, b) => daysLeft(a) - daysLeft(b));
    const bad = S.items.filter((i) => i.q > 0 && isExpired(i));
    const ask = S.customers
      .filter((c) => c.balance > 0.004)
      .sort((a, b) => (a.oldestPendingAt || a.createdAt) - (b.oldestPendingAt || b.createdAt));
    return { order, first, bad, ask };
  }

  function getDashboardStats(S) {
    const dStr = todayStr();
    const todaySalesList = S.sales.filter((x) => x.d === dStr);
    const todayBills = S.bills.filter((b) => b.d === dStr);
    const todaySalesTotal = round2(todaySalesList.reduce((sum, x) => sum + (Number(x.a) || 0), 0));
    const totalPendingUdhaar = round2(S.customers.reduce((sum, c) => sum + (Number(c.balance) || 0), 0));
    const plan = getPlan(S);
    const recentPayments = S.ledger.filter((l) => l.type === "payment").slice(0, 5);
    const riskValue = round2(plan.first.reduce((sum, i) => sum + i.q * i.p, 0));

    return {
      todaySalesTotal,
      todayBillsCount: todayBills.length,
      todayBills: todayBills.slice(0, 8),
      todaySalesLinesCount: todaySalesList.length,
      totalPendingUdhaar,
      pendingCustomersCount: plan.ask.length,
      totalProducts: S.items.length,
      lowStockCount: plan.order.length,
      expiringCount: plan.first.length,
      expiredCount: plan.bad.length,
      riskValue,
      recentPayments,
      plan
    };
  }

  // Reports computation (strictly separates revenue from profit!)
  function getReports(S, rangeDays) {
    const days = rangeDays || 30;
    const now = Date.now();
    const cutoff = now - days * DAY;
    const salesInRange = S.sales.filter((s) => s.t >= cutoff);
    const billsInRange = S.bills.filter((b) => b.t >= cutoff);
    const paymentsInRange = S.ledger.filter((l) => l.type === "payment" && l.t >= cutoff);

    // Daily buckets (last 7 days)
    const daily = [];
    for (let i = 6; i >= 0; i--) {
      const ts = now - i * DAY;
      const key = isoDate(ts);
      const label = new Date(ts).toLocaleDateString("en-IN", { day: "2-digit", month: "short" });
      const total = round2(S.sales.filter((s) => isoDate(s.t) === key).reduce((a, x) => a + x.a, 0));
      daily.push({ key, label, value: total });
    }

    // Weekly buckets (last 4 weeks)
    const weekly = [];
    for (let i = 3; i >= 0; i--) {
      const start = now - (i + 1) * 7 * DAY;
      const end = now - i * 7 * DAY;
      const total = round2(S.sales.filter((s) => s.t > start && s.t <= end).reduce((a, x) => a + x.a, 0));
      weekly.push({ key: `W-${i}`, label: i === 0 ? "This wk" : `${i}w ago`, value: total });
    }

    // Monthly buckets (last 6 months)
    const monthly = [];
    const baseDate = new Date(now);
    for (let i = 5; i >= 0; i--) {
      const d = new Date(baseDate.getFullYear(), baseDate.getMonth() - i, 1);
      const ym = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
      const label = d.toLocaleDateString("en-IN", { month: "short" });
      const total = round2(
        S.sales
          .filter((s) => {
            const sd = new Date(s.t);
            return `${sd.getFullYear()}-${String(sd.getMonth() + 1).padStart(2, "0")}` === ym;
          })
          .reduce((a, x) => a + x.a, 0)
      );
      monthly.push({ key: ym, label, value: total });
    }

    const totalRevenue = round2(salesInRange.reduce((a, x) => a + x.a, 0));
    const cashSales = round2(
      salesInRange.filter((s) => s.paymentType !== "credit").reduce((a, x) => a + x.a, 0)
    );
    const creditSales = round2(
      salesInRange.filter((s) => s.paymentType === "credit").reduce((a, x) => a + x.a, 0)
    );
    const paymentsCollected = round2(paymentsInRange.reduce((a, x) => a + x.paid, 0));
    const outstandingUdhaar = round2(S.customers.reduce((a, c) => a + c.balance, 0));

    // Profit strictly from lines where purchase cost is known
    let costTrackedRevenue = 0;
    let costTrackedTotalCost = 0;
    let costTrackedLines = 0;
    let missingCostLines = 0;
    salesInRange.forEach((s) => {
      if (s.cost !== null && s.cost !== undefined && Number.isFinite(Number(s.cost))) {
        costTrackedRevenue += s.a;
        costTrackedTotalCost += s.cost * s.q;
        costTrackedLines += 1;
      } else {
        missingCostLines += 1;
      }
    });
    const estimatedProfit = costTrackedLines > 0 ? round2(costTrackedRevenue - costTrackedTotalCost) : null;

    // Product performance
    const perfMap = new Map();
    S.items.forEach((it) => {
      perfMap.set(it.id, { itemId: it.id, name: it.n, qty: 0, revenue: 0, stock: it.q });
    });
    salesInRange.forEach((s) => {
      const key = s.itemId && perfMap.has(s.itemId) ? s.itemId : s.itemId || normName(s.n);
      if (!perfMap.has(key)) {
        perfMap.set(key, { itemId: s.itemId || "", name: s.n, qty: 0, revenue: 0, stock: 0 });
      }
      const p = perfMap.get(key);
      p.qty = round2(p.qty + s.q);
      p.revenue = round2(p.revenue + s.a);
    });
    const allPerf = Array.from(perfMap.values());
    const topProducts = allPerf.filter((p) => p.qty > 0).sort((a, b) => b.revenue - a.revenue).slice(0, 6);
    const lowProducts = [...allPerf].sort((a, b) => a.qty - b.qty || a.revenue - b.revenue).slice(0, 6);

    return {
      rangeDays: days,
      daily,
      weekly,
      monthly,
      todayTotal: daily[daily.length - 1].value,
      weekTotal: weekly[weekly.length - 1].value,
      monthTotal: monthly[monthly.length - 1].value,
      totalRevenue,
      cashSales,
      creditSales,
      paymentsCollected,
      outstandingUdhaar,
      billsCount: billsInRange.length,
      costTrackedRevenue: round2(costTrackedRevenue),
      costTrackedTotalCost: round2(costTrackedTotalCost),
      costTrackedLines,
      missingCostLines,
      estimatedProfit,
      topProducts,
      lowProducts
    };
  }

  // Backup / Restore & CSV Exports
  function validateAndParseBackup(jsonText) {
    let parsed;
    try {
      parsed = JSON.parse(jsonText);
    } catch (e) {
      throw new Error("Invalid JSON format. Check the backup text or file.");
    }
    if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
      throw new Error("Backup must be a valid Dukaan Sahayak JSON object.");
    }
    if (!Array.isArray(parsed.items) || !Array.isArray(parsed.sales) || !Array.isArray(parsed.dues)) {
      throw new Error("Backup is missing required items, sales, or dues arrays.");
    }
    const migrated = migrateState(parsed);
    return {
      state: migrated,
      summary: {
        isLegacy: !parsed.schemaVersion || parsed.schemaVersion < SCHEMA_VERSION,
        items: migrated.items.length,
        customers: migrated.customers.length,
        sales: migrated.sales.length,
        bills: migrated.bills.length,
        ledger: migrated.ledger.length,
        suppliers: migrated.suppliers.length,
        purchases: migrated.purchases.length
      }
    };
  }

  function csvCell(v) {
    const s = String(v === null || v === undefined ? "" : v);
    if (/[",\n\r]/.test(s)) return `"${s.replace(/"/g, '""')}"`;
    return s;
  }

  function toCSV(headers, rows) {
    return [headers.map(csvCell).join(","), ...rows.map((r) => r.map(csvCell).join(","))].join("\r\n");
  }

  function exportCSV(S, kind) {
    if (kind === "inventory") {
      return toCSV(
        ["Name", "Category", "Barcode", "Quantity", "MinStock", "PurchaseCost", "SellingPrice", "ExpiryDate"],
        S.items.map((i) => [i.n, i.category, i.barcode, i.q, i.minQty, i.cost ?? "", i.p, i.e || ""])
      );
    }
    if (kind === "customers") {
      return toCSV(
        ["Name", "Phone", "TotalBorrowed", "TotalPaid", "Balance", "OldestPendingDays"],
        S.customers.map((c) => [c.n, formatPhoneDisplay(c.phone), c.totalBorrowed, c.totalPaid, c.balance, c.balance > 0 ? dueAge(c.oldestPendingAt) : 0])
      );
    }
    if (kind === "sales") {
      return toCSV(
        ["DateTime", "BillNo", "Item", "Qty", "NetAmount", "UnitCost", "PaymentType", "Customer"],
        S.sales.map((s) => [new Date(s.t).toISOString(), s.billNo, s.n, s.q, s.a, s.cost ?? "", s.paymentType, s.customerName])
      );
    }
    if (kind === "ledger") {
      return toCSV(
        ["DateTime", "Customer", "Type", "Added", "Paid", "BalanceAfter", "Note", "BillNo"],
        S.ledger.map((l) => [new Date(l.t).toISOString(), l.customerName, l.type, l.added, l.paid, l.balance, l.note, l.billNo])
      );
    }
    throw new Error("Unknown CSV export type");
  }

  DS.store = {
    uid,
    todayStr,
    isoDate,
    round2,
    normName,
    normalizePhone,
    isValidPhone,
    formatPhoneDisplay,
    freshState,
    migrateState,
    syncLegacyDues,
    loadState,
    saveState,
    daysLeft,
    isExpired,
    isExpiringSoon,
    isLowStock,
    runwayDays,
    dueAge,
    findItem,
    findItemByBarcode,
    findCustomer,
    findSupplier,
    upsertStock,
    deleteItem,
    upsertCustomer,
    deleteCustomer,
    addUdhaar,
    receivePayment,
    createBill,
    upsertSupplier,
    deleteSupplier,
    recordPurchase,
    getPlan,
    getDashboardStats,
    getReports,
    validateAndParseBackup,
    exportCSV
  };
})(typeof window !== "undefined" ? window : globalThis);
