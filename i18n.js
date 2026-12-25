/* Dukaan Sahayak - Language & Reminder Templates (English, Hindi, Hinglish) */
(function (root) {
  "use strict";
  const DS = (root.DS = root.DS || {});

  const UI = {
    // Navigation
    nav_home:     { en: "Today",     hi: "आज",       hg: "Aaj" },
    nav_bill:     { en: "Bill",      hi: "बिल",      hg: "Bill" },
    nav_stock:    { en: "Stock",     hi: "माल",      hg: "Stock" },
    nav_due:      { en: "Udhaar",    hi: "उधार",     hg: "Udhaar" },
    nav_reports:  { en: "Reports",   hi: "रिपोर्ट",   hg: "Reports" },
    nav_ai:       { en: "Sahayak",   hi: "सहायक",    hg: "Sahayak" },
    nav_more:     { en: "More",      hi: "अन्य",     hg: "More" },

    // Common
    save:         { en: "Save",      hi: "सेव करें",  hg: "Save karein" },
    cancel:       { en: "Cancel",    hi: "रद्द करें", hg: "Cancel" },
    close:        { en: "Close",     hi: "बंद करें",  hg: "Band karein" },
    edit:         { en: "Edit",      hi: "बदलें",    hg: "Edit" },
    del:          { en: "Delete",    hi: "हटाएँ",    hg: "Delete" },
    add:          { en: "Add",       hi: "जोड़ें",    hg: "Add karein" },
    clear:        { en: "Clear",     hi: "साफ़ करें", hg: "Clear" },
    search:       { en: "Search",    hi: "खोजें",    hg: "Search" },
    all:          { en: "All",       hi: "सभी",      hg: "Sab" },
    nothing:      { en: "Nothing here yet.", hi: "अभी यहाँ कुछ नहीं है।", hg: "Abhi yahan kuch nahi hai." },
    days:         { en: "days",      hi: "दिन",      hg: "din" },
    left:         { en: "left",      hi: "बचे",      hg: "bache" },
    print:        { en: "Print Receipt", hi: "रसीद प्रिंट करें", hg: "Receipt Print" },
    confirm:      { en: "Confirm",   hi: "पुष्टि करें", hg: "Confirm" },

    // Dashboard
    dash_title:   { en: "Today's Dashboard", hi: "आज का डैशबोर्ड", hg: "Aaj ka Dashboard" },
    hear_brief:   { en: "Hear Morning Briefing", hi: "सुबह की रिपोर्ट सुनें", hg: "Morning Briefing sunein" },
    kpi_sales:    { en: "Today's Sales", hi: "आज की बिक्री", hg: "Aaj ki Sales" },
    kpi_udhaar:   { en: "Pending Udhaar", hi: "बाकी उधार", hg: "Baaki Udhaar" },
    kpi_products: { en: "Total Products", hi: "कुल सामान", hg: "Total Products" },
    kpi_alerts:   { en: "Alerts", hi: "चेतावनी", hg: "Alerts" },
    qa_bill:      { en: "New Bill", hi: "नया बिल", hg: "Naya Bill" },
    qa_stock:     { en: "Add Stock", hi: "माल जोड़ें", hg: "Stock jodein" },
    qa_customer:  { en: "Add Customer", hi: "ग्राहक जोड़ें", hg: "Customer jodein" },
    qa_udhaar:    { en: "Check Udhaar", hi: "उधार देखें", hg: "Udhaar dekhein" },
    qa_ai:        { en: "AI Assistant", hi: "AI सहायक", hg: "AI Sahayak" },
    sec_expired:  { en: "Expired — Remove Now", hi: "एक्सपायर — तुरंत हटाएँ", hg: "Expired — Turant hatayein" },
    sec_low:      { en: "Low Stock — Order Now", hi: "कम माल — अभी मंगाएँ", hg: "Low Stock — Abhi mangayein" },
    sec_expiring: { en: "Sell First (Expiring Soon)", hi: "पहले बेचें (जल्द एक्सपायर)", hg: "Pehle bechein (Expiring soon)" },
    sec_ask:      { en: "Oldest Pending Udhaar", hi: "सबसे पुराना उधार", hg: "Sabse purana Udhaar" },
    sec_today_tx: { en: "Today's Transactions", hi: "आज के लेन-देन", hg: "Aaj ke Bills" },
    sec_rec_pay:  { en: "Recent Customer Payments", hi: "हाल में मिले पेमेंट", hg: "Recent Payments" },
    money_risk:   { en: "Stock Value at Risk", hi: "नुकसान के खतरे वाला माल", hg: "Risk wala maal" },
    money_saved:  { en: "Money Saved & Recovered", hi: "बचाया और वसूला पैसा", hg: "Bachaya & Vasoola paisa" },
    udhaar_rec:   { en: "Udhaar Recovered", hi: "वसूला गया उधार", hg: "Vasoola Udhaar" },
    sold_exp:     { en: "Sold Before Expiry", hi: "एक्सपायरी से पहले बिका", hg: "Expiry se pehle bika" },
    send_order:   { en: "Send Supplier Order on WhatsApp", hi: "सप्लायर को WhatsApp ऑर्डर भेजें", hg: "Supplier ko WhatsApp order" },
    ai_offer:     { en: "AI Offer Idea", hi: "AI ऑफर सुझाव", hg: "AI Offer idea" },

    // Billing
    bill_title:   { en: "New Bill", hi: "नया बिल", hg: "Naya Bill" },
    bill_search:  { en: "Search product or barcode…", hi: "सामान या बारकोड खोजें…", hg: "Product ya barcode khojein…" },
    cart_empty:   { en: "Tap items to add them to the bill.", hi: "बिल में जोड़ने के लिए सामान चुनें।", hg: "Bill mein jodne ke liye item chunein." },
    subtotal:     { en: "Subtotal", hi: "कुल राशि", hg: "Subtotal" },
    discount:     { en: "Discount", hi: "छूट", hg: "Discount" },
    total:        { en: "Total", hi: "कुल", hg: "Total" },
    cash_pay:     { en: "Cash Received", hi: "नकद मिला", hg: "Cash Mila" },
    udhaar_pay:   { en: "Add to Udhaar", hi: "उधार में जोड़ें", hg: "Udhaar mein jodein" },
    select_cust:  { en: "Select customer (required for udhaar)", hi: "ग्राहक चुनें (उधार के लिए ज़रूरी)", hg: "Customer chunein (udhaar ke liye zaroori)" },

    // Stock
    stock_title:  { en: "Inventory & Stock", hi: "माल और स्टॉक", hg: "Inventory & Stock" },
    add_product:  { en: "Add New Product", hi: "नया सामान जोड़ें", hg: "Naya Product jodein" },
    edit_product: { en: "Edit Product", hi: "सामान बदलें", hg: "Product edit karein" },
    stock_hist:   { en: "Adjustment History", hi: "स्टॉक बदलाव इतिहास", hg: "Stock history" },
    scan_barcode: { en: "Scan Barcode", hi: "बारकोड स्कैन", hg: "Barcode Scan" },

    // Udhaar & Customers
    due_title:    { en: "Udhaar & Customers", hi: "उधार और ग्राहक", hg: "Udhaar & Customers" },
    add_cust:     { en: "Add Customer", hi: "ग्राहक जोड़ें", hg: "Customer jodein" },
    add_udhaar:   { en: "Add Udhaar", hi: "उधार जोड़ें", hg: "Udhaar jodein" },
    remind_wa:    { en: "WhatsApp", hi: "WhatsApp", hg: "WhatsApp" },
    remind_all:   { en: "Review & Remind All Pending", hi: "सभी बाकी उधार रिमाइंडर देखें", hg: "Sab pending reminders review karein" },
    ledger:       { en: "Ledger", hi: "खाता-बही", hg: "Ledger" },
    receive_pay:  { en: "Receive Payment", hi: "पेमेंट जमा करें", hg: "Payment lein" },

    // Reports
    rep_title:    { en: "Business Reports", hi: "बिज़नेस रिपोर्ट", hg: "Business Reports" },

    // AI
    ai_title:     { en: "Sahayak AI Assistant", hi: "सहायक AI असिस्टेंट", hg: "Sahayak AI Assistant" },
    ai_do:        { en: "Run Task", hi: "कर दो", hg: "Kar do" },
    ai_undo:      { en: "Undo Last AI Change", hi: "AI का पिछला काम वापस लें", hg: "AI ka change undo karein" },
    ai_unavail:   { en: "AI service is not connected in this browser.", hi: "इस ब्राउज़र में AI सेवा जुड़ी नहीं है।", hg: "Is browser mein AI service connected nahi hai." },

    // More / Settings
    more_title:   { en: "Suppliers, Backup & Settings", hi: "सप्लायर, बैकअप और सेटिंग्स", hg: "Suppliers, Backup & Settings" }
  };

  DS.lang = function (S) {
    if (S && (S.lang === "en" || S.lang === "hi" || S.lang === "hg")) return S.lang;
    return S && S.hi === false ? "en" : "hi";
  };

  DS.t = function (key, lang) {
    const entry = UI[key];
    if (!entry) return key;
    return entry[lang] || entry.en || key;
  };

  DS.fmtINR = function (n) {
    const num = Number(n) || 0;
    const sign = num < 0 ? "-" : "";
    return sign + "₹" + Math.round(Math.abs(num)).toLocaleString("en-IN");
  };

  DS.fmtINRDec = function (n) {
    const num = Number(n) || 0;
    const sign = num < 0 ? "-" : "";
    const abs = Math.abs(num);
    const hasDec = Math.abs(abs - Math.round(abs)) > 0.004;
    return (
      sign +
      "₹" +
      abs.toLocaleString("en-IN", {
        minimumFractionDigits: hasDec ? 2 : 0,
        maximumFractionDigits: 2
      })
    );
  };

  // Personalized WhatsApp payment reminders in Hindi, Hinglish, and English
  DS.reminderMessage = function (opts) {
    const name = String(opts.name || "").trim();
    const amount = DS.fmtINR(opts.amount);
    const shop = String(opts.shopName || "Dukaan Sahayak").trim();
    const upi = String(opts.upiId || "").trim();
    const days = Number(opts.days || 0);
    const lang = opts.lang || "hg";
    const upiLineEn = upi ? `\nUPI ID: ${upi}` : "";
    const upiLineHi = upi ? `\nUPI ID: ${upi}` : "";
    const upiLineHg = upi ? `\nUPI ID: ${upi}` : "";

    if (lang === "hi") {
      const ageText = days > 14 ? ` (${days} दिन से बाकी)` : "";
      return (
        `नमस्ते ${name} जी!\n\n` +
        `आपका ${amount} का उधार${ageText} अभी बाकी है। कृपया सुविधा के अनुसार पेमेंट कर दें।` +
        upiLineHi +
        `\n\nधन्यवाद!\n${shop}`
      );
    }

    if (lang === "en") {
      const ageText = days > 14 ? ` (pending for ${days} days)` : "";
      return (
        `Hello ${name} ji,\n\n` +
        `Your balance of ${amount}${ageText} is currently pending. Kindly clear the payment at your convenience.` +
        upiLineEn +
        `\n\nThank you!\n${shop}`
      );
    }

    // Default: Hinglish (matches user's exact preferred example format)
    const ageText = days > 14 ? ` (${days} din se baaki)` : "";
    return (
      `Namaste ${name} ji!\n\n` +
      `Aapka ${amount} ka udhaar${ageText} abhi baaki hai. Kripya suvidha ke anusaar payment kar dein.` +
      upiLineHg +
      `\n\nDhanyavaad!\n${shop}`
    );
  };

  DS.supplierOrderMessage = function (opts) {
    const shop = String(opts.shopName || "Dukaan Sahayak").trim();
    const supplier = opts.supplierName ? ` ${opts.supplierName} ji` : "";
    const lines = (opts.lines || []).map((l) => `- ${l.name}: ${l.qty} pcs`).join("\n");
    const lang = opts.lang || "hg";

    if (lang === "hi") {
      return `नमस्ते${supplier}!\n\nकृपया निम्न सामान का ऑर्डर तैयार कर दें:\n${lines}\n\nधन्यवाद!\n${shop}`;
    }
    if (lang === "en") {
      return `Hello${supplier},\n\nPlease prepare the following stock order:\n${lines}\n\nThank you!\n${shop}`;
    }
    return `Namaste${supplier}!\n\nKripya yeh maal bhej dein:\n${lines}\n\nDhanyavaad!\n${shop}`;
  };

  DS.billReceiptText = function (bill, shopName, lang) {
    const shop = String(shopName || "Dukaan Sahayak").trim();
    const dt = new Date(bill.t).toLocaleString("en-IN", {
      day: "2-digit",
      month: "short",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit"
    });
    const items = bill.lines
      .map((l) => `${l.n} x${l.q} = ${DS.fmtINRDec(l.q * l.p)}`)
      .join("\n");
    const discLine = bill.discount > 0 ? `\nDiscount: -${DS.fmtINRDec(bill.discount)}` : "";
    const custLine = bill.customerName ? `\nCustomer: ${bill.customerName}` : "";
    const payLabel = bill.paymentType === "credit" ? "Udhaar" : "Cash";
    if (lang === "hi") {
      return `${shop}\nबिल नं: ${bill.billNo}\nतारीख: ${dt}${custLine}\n---\n${items}${discLine}\nकुल: ${DS.fmtINRDec(bill.total)} (${payLabel})\nधन्यवाद!`;
    }
    return `${shop}\nBill No: ${bill.billNo}\nDate: ${dt}${custLine}\n---\n${items}${discLine}\nTotal: ${DS.fmtINRDec(bill.total)} (${payLabel})\nDhanyavaad!`;
  };
})(typeof window !== "undefined" ? window : globalThis);
