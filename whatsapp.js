/* Dukaan Sahayak - WhatsApp Click-to-Chat & Future Cloud API Adapter */
(function (root) {
  "use strict";
  const DS = (root.DS = root.DS || {});

  // Builds official WhatsApp click-to-chat URL.
  // Uses recipient's normalized digits (e.g. 919876543210) when available.
  function buildClickToChatUrl(phone, message) {
    const normalized = DS.store.normalizePhone(phone);
    const text = encodeURIComponent(String(message || ""));
    if (normalized) {
      return `https://wa.me/${normalized}?text=${text}`;
    }
    return `https://wa.me/?text=${text}`;
  }

  function buildCustomerReminder(S, customer, overrideLang) {
    const lang = overrideLang || S.settings.reminderLang || "hg";
    const days = customer.balance > 0 ? DS.store.dueAge(customer.oldestPendingAt || customer.createdAt) : 0;
    const message = DS.reminderMessage({
      name: customer.n,
      amount: customer.balance,
      shopName: S.settings.shopName || "Dukaan Sahayak",
      upiId: S.settings.upiId || "",
      days,
      lang
    });
    const normalizedPhone = DS.store.normalizePhone(customer.phone);
    return {
      customerId: customer.id,
      customerName: customer.n,
      phoneRaw: customer.phone || "",
      phoneNormalized: normalizedPhone,
      phoneDisplay: normalizedPhone ? DS.store.formatPhoneDisplay(normalizedPhone) : "",
      hasValidPhone: Boolean(normalizedPhone),
      amount: customer.balance,
      days,
      lang,
      message,
      url: buildClickToChatUrl(normalizedPhone, message)
    };
  }

  function buildSupplierOrder(S, supplier, orderLines, overrideLang) {
    const lang = overrideLang || S.settings.reminderLang || "hg";
    const lines = (orderLines || []).map((o) => ({
      name: o.item ? o.item.n : o.name,
      qty: o.suggested || o.qty || 1
    }));
    const message = DS.supplierOrderMessage({
      shopName: S.settings.shopName || "Dukaan Sahayak",
      supplierName: supplier ? supplier.n : "",
      lines,
      lang
    });
    const phone = (supplier && supplier.phone) || S.settings.supplierPhone || "";
    const normalizedPhone = DS.store.normalizePhone(phone);
    return {
      supplierName: supplier ? supplier.n : "",
      phoneNormalized: normalizedPhone,
      phoneDisplay: normalizedPhone ? DS.store.formatPhoneDisplay(normalizedPhone) : "",
      hasValidPhone: Boolean(normalizedPhone),
      message,
      url: buildClickToChatUrl(normalizedPhone, message)
    };
  }

  function openClickToChat(url) {
    if (typeof root.open === "function") {
      return root.open(url, "_blank", "noopener,noreferrer");
    }
    return null;
  }

  // Adapter interface keeping architecture ready for future official
  // WhatsApp Business Cloud API integration via a secure backend.
  const cloudApiAdapter = {
    configured: false,
    provider: "meta_whatsapp_cloud_api",
    requirements: [
      "Backend server / serverless function (never store tokens in browser HTML)",
      "Verified Meta WhatsApp Business phone number & access token",
      "Meta-approved reminder message templates (outside 24h customer window)",
      "Recorded customer opt-in consent before sending automated reminders"
    ],
    sendTemplate: async function () {
      throw new Error(
        "WhatsApp Business Cloud API is not configured. Use click-to-chat review & send instead."
      );
    }
  };

  DS.whatsapp = {
    buildClickToChatUrl,
    buildCustomerReminder,
    buildSupplierOrder,
    openClickToChat,
    cloudApiAdapter
  };
})(typeof window !== "undefined" ? window : globalThis);
