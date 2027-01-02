(function () {
  const dict = window.BASTAU_I18N;
  const langs = ["kk", "ru", "en"];
  let current = "kk";

  // ---------- Тіл ауыстыру ----------
  function t(key) {
    return (dict[current] && dict[current][key]) || dict.kk[key] || key;
  }

  function applyLang(lang) {
    if (!langs.includes(lang)) lang = "kk";
    current = lang;
    document.documentElement.lang = lang;
    document.title = t("meta.title");
    const desc = document.querySelector('meta[name="description"]');
    if (desc) desc.setAttribute("content", t("meta.desc"));

    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });

    document.querySelectorAll("[data-i18n-alt]").forEach((el) => {
      el.alt = t(el.dataset.i18nAlt);
    });

    document.querySelectorAll("[data-lang]").forEach((btn) => {
      btn.setAttribute("aria-pressed", String(btn.dataset.lang === lang));
    });

    nav.setAttribute("aria-label", t("nav.menu"));
    burger.setAttribute("aria-label", t("nav.menu"));
    status.textContent = "";
    fallback.hidden = true;
    waLink.hidden = !WHATSAPP;
    waLink.href = `https://wa.me/${WHATSAPP}?text=${encodeURIComponent(t("contact.waText"))}`;
    tgLinks.forEach((a) => { a.href = `https://t.me/${BOT}?start=${lang}`; });

    try { localStorage.setItem("bastau-lang", lang); } catch (e) {}
  }

  // ---------- Мобильді мәзір ----------
  const burger = document.querySelector(".burger");
  const nav = document.getElementById("nav");

  function closeNav() {
    nav.classList.remove("is-open");
    burger.setAttribute("aria-expanded", "false");
  }

  burger.addEventListener("click", () => {
    const open = nav.classList.toggle("is-open");
    burger.setAttribute("aria-expanded", String(open));
  });
  nav.querySelectorAll("a").forEach((a) => a.addEventListener("click", closeNav));
  document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeNav(); });

  // ---------- Өтінім формасы ----------
  const form = document.getElementById("contactForm");
  const status = document.getElementById("formStatus");
  const emailRe = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  const TO = "bastauteam@gmail.com";
  const BOT = "Bastau_team_bot";
  const WHATSAPP = ""; // тек сандар, мысалы 77011234567. Бос тұрса, батырма көрінбейді
  const waLink = document.getElementById("waLink");
  const LEAD_URL = "https://odd-poetry-4260.asilbekkarshiga99.workers.dev/lead"; // коды: bot/worker.js
  const tgLinks = [document.getElementById("tgLink"), document.getElementById("tgFallback")];
  const submitBtn = form.querySelector("button[type=submit]");

  // Өтінім Telegram-ға жетпесе ғана көрінеді: бот, Gmail немесе мәтінді көшіру
  const fallback = document.getElementById("formFallback");
  const gmailLink = document.getElementById("gmailLink");
  let requestText = "";

  document.getElementById("copyRequest").addEventListener("click", async () => {
    try {
      await navigator.clipboard.writeText(requestText);
      status.textContent = `${t("form.copied")} ${TO}`;
      status.className = "form__status is-ok";
    } catch (e) {
      status.textContent = `${t("form.copyFail")} ${TO}`;
      status.className = "form__status is-error";
    }
  });

  async function sendLead(lead) {
    const stop = new AbortController();
    const timer = setTimeout(() => stop.abort(), 10000);
    try {
      const res = await fetch(LEAD_URL, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify(lead),
        signal: stop.signal
      });
      if (!res.ok) return null;
      return await res.json().catch(() => ({}));
    } catch (e) {
      return null;
    } finally {
      clearTimeout(timer);
    }
  }

  function setError(input, msg) {
    input.setAttribute("aria-invalid", "true");
    status.textContent = msg;
    status.className = "form__status is-error";
    input.focus();
  }

  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    form.querySelectorAll("[aria-invalid]").forEach((el) => el.removeAttribute("aria-invalid"));
    fallback.hidden = true;

    const name = form.elements.name.value.trim();
    const phone = form.elements.phone.value.trim();
    const email = form.elements.email.value.trim();
    const select = form.elements.service;
    const service = select.options[select.selectedIndex].textContent;
    const message = form.elements.message.value.trim();
    const channel = form.elements.channel.value;

    if (!name) return setError(form.elements.name, t("form.err.name"));
    const digits = phone.replace(/\D/g, "").replace(/^8(?=\d{10}$)/, "7");
    if (!/^[\d\s()+.-]+$/.test(phone) || digits.length < 11 || digits.length > 15) {
      return setError(form.elements.phone, t("form.err.phone"));
    }
    if (!emailRe.test(email)) return setError(form.elements.email, t("form.err.email"));

    const body = [
      `${t("form.name")}: ${name}`,
      `${t("form.phone")}: ${phone}`,
      `Email: ${email}`,
      `${t("form.channel")} ${channel}`,
      `${t("form.service")} ${service}`,
      "",
      `${t("form.msg")}:`,
      message || "—"
    ].join("\n");

    const subject = encodeURIComponent(t("form.subject"));
    const encodedBody = encodeURIComponent(body);

    requestText = body;
    gmailLink.href = `https://mail.google.com/mail/?view=cm&fs=1&to=${TO}&su=${subject}&body=${encodedBody}`;

    submitBtn.disabled = true;
    status.textContent = t("form.sending");
    status.className = "form__status";
    // Иесі сілтемені басып, клиент таңдаған жерде бірден жаза алады
    const chat = channel === "WhatsApp" ? `https://wa.me/${digits}` : `https://t.me/+${digits}`;
    const sent = await sendLead({
      name, phone, email, service,
      message: `Жауап беру: ${channel} — ${chat}\n\n${message}`.trim(),
      website: form.elements.website.value
    });
    submitBtn.disabled = false;

    status.textContent = !sent ? t("form.fail")
      : sent.number ? `${t("form.ok")} ${t("form.number")} ${sent.number}` : t("form.ok");
    status.className = `form__status ${sent ? "is-ok" : "is-error"}`;
    fallback.hidden = Boolean(sent);
    if (sent) form.reset();
  });

  // ---------- Іске қосу ----------
  document.querySelectorAll("[data-lang]").forEach((btn) => {
    btn.addEventListener("click", () => applyLang(btn.dataset.lang));
  });

  let saved = null;
  try { saved = localStorage.getItem("bastau-lang"); } catch (e) {}
  applyLang(saved || "kk"); // әдепкі тіл — қазақша

  document.getElementById("year").textContent = new Date().getFullYear();
})();
