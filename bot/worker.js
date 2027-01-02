// Bastau — өтінім қабылдайтын Telegram бот (Cloudflare Worker).
// Құпия мәндер осы файлда ЕМЕС, Cloudflare баптауында тұрады:
//   BOT_TOKEN       — BotFather берген кілт
//   WEBHOOK_SECRET  — өзіңіз ойлап тапқан ұзын құпиясөз (латын әріптері, сандар, _ және -)
//   OWNER_CHAT_ID   — өтінім келетін чаттың ID-і (ботқа /id жазып білесіз)
// Өтінім нөмірлері (#0001, #0002…) D1 дерекқорында саналады, байланыс атауы — DB.
// Сол DB арқылы бот атын, телефонын, поштасын рет-ретімен сұрайды.
// DB қосылмаса да бот істейді: бір хабарлама қабылдайды, нөмір бермейді.

const SITE_ORIGIN = "https://bastau-team.github.io";
const LANGS = ["kk", "ru", "en"];
const SERVICES = ["site", "bot", "app", "design", "unknown"];

const T = {
  kk: {
    hello: "Сәлеметсіз бе! Бұл — Bastau командасының боты. Не керек екенін таңдаңыз:",
    site: "Сайт", bot: "Telegram бот", app: "Қосымша", design: "Дизайн", unknown: "Әлі білмеймін",
    ask: "Жобаңызды бір хабарламамен қысқаша жазыңыз: не істейсіз, не керек, қашанға керек.",
    askName: "Атыңыз кім?",
    askPhone: "Телефон нөміріңізді жазыңыз немесе төмендегі батырманы басыңыз.",
    askEmail: "Gmail поштаңызды жазыңыз (басқа email де болады).",
    badProject: "Жобаңызды сөзбен жазыңыз, кемінде бірнеше сөз.",
    badName: "Атыңызды жазыңыз.",
    badPhone: "Нөмір дұрыс емес сияқты. Мысалы: +7 701 123 45 67",
    badEmail: "Email дұрыс емес сияқты. Мысалы: name@gmail.com",
    done: "Рақмет, {n}өтініміңіз қабылданды. Бір күн ішінде осы чатта жауап береміз.",
    got: "Хабарыңыз жетті, осы чатта жауап береміз.",
    phone: "Қаласаңыз, телефон нөміріңізді де қалдырыңыз.",
    share: "Нөмірімді жіберу",
    fail: "Кешіріңіз, хабар жетпей қалды. Бізге поштамен жазыңыз: bastauteam@gmail.com"
  },
  ru: {
    hello: "Здравствуйте! Это бот команды Bastau. Выберите, что вам нужно:",
    site: "Сайт", bot: "Telegram-бот", app: "Приложение", design: "Дизайн", unknown: "Пока не знаю",
    ask: "Опишите проект одним сообщением: чем занимаетесь, что нужно и к какому сроку.",
    askName: "Как вас зовут?",
    askPhone: "Напишите номер телефона или нажмите кнопку ниже.",
    askEmail: "Напишите ваш Gmail (подойдёт и другой email).",
    badProject: "Опишите проект словами, хотя бы в нескольких словах.",
    badName: "Напишите, пожалуйста, ваше имя.",
    badPhone: "Похоже, номер неверный. Например: +7 701 123 45 67",
    badEmail: "Похоже, email неверный. Например: name@gmail.com",
    done: "Спасибо, заявка {n}принята. Ответим в этом чате в течение дня.",
    got: "Сообщение получено, ответим в этом чате.",
    phone: "Если хотите, оставьте и номер телефона.",
    share: "Отправить мой номер",
    fail: "Извините, сообщение не дошло. Напишите нам на почту: bastauteam@gmail.com"
  },
  en: {
    hello: "Hello! This is the Bastau team's bot. Choose what you need:",
    site: "Website", bot: "Telegram bot", app: "App", design: "Design", unknown: "Not sure yet",
    ask: "Describe your project in one message: what you do, what you need and by when.",
    askName: "What is your name?",
    askPhone: "Type your phone number or tap the button below.",
    askEmail: "Type your Gmail address (another email is fine too).",
    badProject: "Please describe the project in a few words.",
    badName: "Please type your name.",
    badPhone: "That number looks wrong. Example: +7 701 123 45 67",
    badEmail: "That email looks wrong. Example: name@gmail.com",
    done: "Thank you, we have your request{n}. We'll reply in this chat within a day.",
    got: "We have your message and will reply in this chat.",
    phone: "You can also leave your phone number if you like.",
    share: "Send my number",
    fail: "Sorry, your message didn't get through. Please email us: bastauteam@gmail.com"
  }
};

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === "/telegram" && request.method === "POST") return onTelegram(request, env);
    if (url.pathname === "/lead") return onSiteForm(request, env);
    if (url.pathname === "/setup") return onSetup(url, env);
    return new Response("Bastau bot");
  }
};

async function tg(env, method, params) {
  const res = await fetch(`https://api.telegram.org/bot${env.BOT_TOKEN}/${method}`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify(params)
  });
  const data = await res.json();
  if (!data.ok) throw new Error(`${method}: ${data.description}`);
  return data.result;
}

const send = (env, chat_id, text, extra = {}) =>
  tg(env, "sendMessage", { chat_id, text: text.slice(0, 4096), link_preview_options: { is_disabled: true }, ...extra });

// ---------- Бір рет ашылады: ботты осы мекенжайға қосады ----------
async function onSetup(url, env) {
  if (!env.WEBHOOK_SECRET || url.searchParams.get("key") !== env.WEBHOOK_SECRET) {
    return new Response("Кілт дұрыс емес", { status: 403 });
  }
  try {
    await tg(env, "setWebhook", {
      url: `${url.origin}/telegram`,
      secret_token: env.WEBHOOK_SECRET,
      allowed_updates: ["message", "callback_query"]
    });
    await tg(env, "setMyCommands", { commands: [{ command: "start", description: "Өтінім қалдыру" }] });
    const me = await tg(env, "getMe", {});
    const db = env.DB ? "Дерекқор қосулы: нөмір беріледі, аты, телефоны, поштасы сұралады." : "DB дерекқоры қосылмаған: нөмір берілмейді, аты мен поштасы сұралмайды.";
    return new Response(`Дайын: @${me.username} қосылды. ${db} Ботқа /id деп жазсаңыз, чат нөмірін айтады.`);
  } catch (e) {
    return new Response(`Қосылмады. ${e.message}`, { status: 502 });
  }
}

// ---------- Telegram-нан келген хабарлар ----------
async function onTelegram(request, env) {
  if (!env.WEBHOOK_SECRET || request.headers.get("x-telegram-bot-api-secret-token") !== env.WEBHOOK_SECRET) {
    return new Response("forbidden", { status: 403 });
  }
  const update = await request.json();
  try {
    if (update.callback_query) await onButton(update.callback_query, env);
    else if (update.message) await onMessage(update.message, env);
  } catch (e) {
    console.error(e.message);
  }
  return new Response("ok"); // әйтпесе Telegram сол хабарды қайта-қайта жібереді
}

const serviceKeys = (lang) => ({
  inline_keyboard: SERVICES.map((s) => [{ text: T[lang][s], callback_data: `s:${lang}:${s}` }])
});

async function askProject(env, chat, user, lang, service) {
  const saved = await saveSession(env, user, { step: "project", lang, service });
  const reply_markup = saved ? { remove_keyboard: true } : { force_reply: true };
  await send(env, chat, `${T[lang][service]}\n\n${T[lang].ask}`, { reply_markup });
}

// ---------- Сұхбат: жоба → аты → телефоны → поштасы ----------
// Жауаптар DB-де тек сұхбат біткенше тұрады. Аяқталмағаны бір тәуліктен кейін өшіріледі.
const DAY = 24 * 60 * 60 * 1000;

async function saveSession(env, user, data) {
  if (!env.DB) return false;
  try {
    await env.DB.prepare("CREATE TABLE IF NOT EXISTS sessions (client TEXT PRIMARY KEY, data TEXT, updated INTEGER)").run();
    await env.DB.prepare("DELETE FROM sessions WHERE updated < ?").bind(Date.now() - DAY).run();
    await env.DB.prepare("INSERT OR REPLACE INTO sessions (client, data, updated) VALUES (?, ?, ?)")
      .bind(String(user), JSON.stringify(data), Date.now()).run();
    return true;
  } catch (e) {
    console.error(e.message);
    return false;
  }
}

async function getSession(env, user) {
  if (!env.DB) return null;
  try {
    const row = await env.DB.prepare("SELECT data FROM sessions WHERE client = ? AND updated >= ?")
      .bind(String(user), Date.now() - DAY).first();
    return row ? JSON.parse(row.data) : null;
  } catch (e) {
    return null; // кесте әлі жасалмаған
  }
}

async function endSession(env, user) {
  if (!env.DB) return;
  try {
    await env.DB.prepare("DELETE FROM sessions WHERE client = ?").bind(String(user)).run();
  } catch (e) { /* кесте әлі жасалмаған */ }
}

const isPhone = (s) => /^[\d\s()+.-]+$/.test(s) && s.replace(/\D/g, "").length >= 10 && s.replace(/\D/g, "").length <= 15;
const isEmail = (s) => s.length <= 200 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s);

async function onStep(m, s, env) {
  const chat = m.chat.id;
  const t = T[s.lang];
  const ownContact = m.contact && m.contact.user_id === m.from.id;
  const phoneKeys = { keyboard: [[{ text: t.share, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true };
  const text = (m.text || "").trim();

  // Сурет, файл немесе дауыс жіберсе, жоғалтпай иесіне береміз де, сұрақты қайталаймыз
  if (!text && !ownContact) await takeLead(m, s.lang, "", env, true);

  if (s.step === "project") {
    if (text.length < 3) return send(env, chat, t.badProject);
    await saveSession(env, m.from.id, { ...s, step: "name", project: text.slice(0, 3000) });
    return send(env, chat, t.askName);
  }
  if (s.step === "name") {
    if (!/\p{L}/u.test(text) || text.length > 100) return send(env, chat, t.badName);
    await saveSession(env, m.from.id, { ...s, step: "phone", name: text.replace(/\s+/g, " ") });
    return send(env, chat, t.askPhone, { reply_markup: phoneKeys });
  }
  if (s.step === "phone") {
    const phone = ownContact ? m.contact.phone_number : text;
    if (!isPhone(phone)) return send(env, chat, t.badPhone, { reply_markup: phoneKeys });
    await saveSession(env, m.from.id, { ...s, step: "email", phone });
    return send(env, chat, t.askEmail, { reply_markup: { remove_keyboard: true } });
  }
  if (!isEmail(text)) return send(env, chat, t.badEmail);

  const number = tag(await newNumber(env, String(m.from.id)));
  try {
    await send(env, env.OWNER_CHAT_ID, [
      head(number ? `Жаңа өтінім ${number}` : "Жаңа өтінім", m.from.id, s.lang),
      `Аты: ${s.name}`,
      `Телефон: ${s.phone}`,
      `Email: ${text}`,
      `Telegram: ${telegramName(m.from)}`,
      `Не керек: ${T.kk[s.service]}`,
      "",
      s.project
    ].join("\n"));
  } catch (e) {
    console.error(e.message);
    return send(env, chat, t.fail);
  }
  await endSession(env, m.from.id);
  return send(env, chat, doneText(s.lang, number), { reply_markup: { remove_keyboard: true } });
}

const telegramName = (u) => [u.first_name, u.last_name].filter(Boolean).join(" ") + (u.username ? ` (@${u.username})` : "");
const doneText = (lang, number) =>
  T[lang].done.replace("{n}", !number ? "" : lang === "en" ? ` ${number}` : `${number} `);

async function onButton(q, env) {
  await tg(env, "answerCallbackQuery", { callback_query_id: q.id });
  const [kind, lang, service] = (q.data || "").split(":");
  if (!LANGS.includes(lang) || !q.message) return;
  const chat = q.message.chat.id;
  if (kind === "l") await send(env, chat, T[lang].hello, { reply_markup: serviceKeys(lang) });
  if (kind === "s" && SERVICES.includes(service)) await askProject(env, chat, q.from.id, lang, service);
}

// ---------- Өтінім нөмірі ----------
const tag = (n) => (n ? `#${String(n).padStart(4, "0")}` : "");

// Жаңа нөмір береді. Клиенттен тек Telegram ID сақталады: кейінгі хабарында сол нөмір көрінуі үшін.
async function newNumber(env, client) {
  if (!env.DB) return 0;
  try {
    await env.DB.prepare(
      "CREATE TABLE IF NOT EXISTS leads (id INTEGER PRIMARY KEY AUTOINCREMENT, client TEXT, created TEXT DEFAULT CURRENT_TIMESTAMP)"
    ).run();
    const row = await env.DB.prepare("INSERT INTO leads (client) VALUES (?) RETURNING id").bind(client).first();
    return row.id;
  } catch (e) {
    console.error(e.message); // нөмір берілмесе де өтінім жоғалмауы керек
    return 0;
  }
}

async function lastNumber(env, client) {
  if (!env.DB) return 0;
  try {
    const row = await env.DB.prepare("SELECT id FROM leads WHERE client = ? ORDER BY id DESC LIMIT 1").bind(client).first();
    return row ? row.id : 0;
  } catch (e) {
    return 0;
  }
}

// Иесіне баратын хабардың бірінші жолы. Жауап қайтарғанда клиент осы жолдан табылады.
const head = (title, id, lang) => `${title} · ID ${id} · ${lang}`;
const HEAD_RE = /^[^\n]* · ID (\d+) · (kk|ru|en)(\n|$)/;

async function onMessage(m, env) {
  const text = m.text || "";
  const chat = m.chat.id;
  const isOwner = env.OWNER_CHAT_ID && String(chat) === String(env.OWNER_CHAT_ID).trim();

  if (/^\/id(@\w+)?$/.test(text)) return send(env, chat, `Осы чаттың ID-і: ${chat}`);

  const quoted = m.reply_to_message;
  const fromBot = quoted && quoted.from && quoted.from.is_bot;
  if (isOwner && fromBot) {
    const found = (quoted.text || "").match(HEAD_RE);
    if (found) return answerClient(m, found[1], env);
  }
  if (m.chat.type !== "private") return;

  const start = text.match(/^\/start(?:\s+(\S+))?$/);
  if (start) {
    await endSession(env, m.from.id); // /start сұхбатты басынан бастайды
    const [lang, service] = (start[1] || "").split("_");
    if (!LANGS.includes(lang)) {
      return send(env, chat, "Тілді таңдаңыз / Выберите язык / Choose a language", {
        reply_markup: { inline_keyboard: [[
          { text: "Қазақша", callback_data: "l:kk" },
          { text: "Русский", callback_data: "l:ru" },
          { text: "English", callback_data: "l:en" }
        ]] }
      });
    }
    if (SERVICES.includes(service)) return askProject(env, chat, m.from.id, lang, service);
    return send(env, chat, T[lang].hello, { reply_markup: serviceKeys(lang) });
  }

  const session = await getSession(env, m.from.id);
  if (session) return onStep(m, session, env);

  // DB жоқ кезде: «Жобаңызды жазыңыз» дегенге жауап па? Тілі мен қызметі сол хабардан белгілі.
  const asked = fromBot && LANGS.find((l) => (quoted.text || "").endsWith(T[l].ask));
  if (isOwner && !asked) {
    return send(env, chat, "Клиентке жауап беру үшін оның өтінімін ұстап тұрып, «Жауап беру» (Reply) басыңыз.");
  }
  const code = (m.from.language_code || "").slice(0, 2);
  const lang = asked || (LANGS.includes(code) ? code : "kk");
  await takeLead(m, lang, asked ? quoted.text.split("\n")[0] : "", env);
}

async function takeLead(m, lang, service, env, quiet = false) {
  const chat = m.chat.id;
  const t = T[lang];
  const u = m.from;
  const ownContact = m.contact && m.contact.user_id === u.id;
  const title = service ? "Жаңа өтінім" : ownContact ? "Телефон нөмірі" : "Хабарлама";
  const number = tag(await (service ? newNumber : lastNumber)(env, String(u.id)));
  const lines = [head(number ? `${title} ${number}` : title, u.id, lang), `Кімнен: ${telegramName(u)}`];
  if (service) lines.push(`Не керек: ${service}`);
  if (ownContact) lines.push(`Телефон: ${m.contact.phone_number}`);
  if (m.text) lines.push("", m.text);

  try {
    await send(env, env.OWNER_CHAT_ID, lines.join("\n"));
    if (!m.text && !ownContact) { // сурет, файл, дауыстық хабар
      await tg(env, "copyMessage", { chat_id: env.OWNER_CHAT_ID, from_chat_id: chat, message_id: m.message_id });
    }
  } catch (e) {
    console.error(e.message);
    return send(env, chat, t.fail);
  }

  if (quiet) return;
  await send(env, chat, service ? doneText(lang, number) : t.got, { reply_markup: { remove_keyboard: true } });
  if (service && !u.username) {
    await send(env, chat, t.phone, {
      reply_markup: { keyboard: [[{ text: t.share, request_contact: true }]], resize_keyboard: true, one_time_keyboard: true }
    });
  }
}

async function answerClient(m, clientId, env) {
  try {
    await tg(env, "copyMessage", { chat_id: clientId, from_chat_id: m.chat.id, message_id: m.message_id });
    await send(env, m.chat.id, "Клиентке жіберілді.");
  } catch (e) {
    await send(env, m.chat.id, `Жіберілмеді: клиент ботты бұғаттаған болуы мүмкін. (${e.message})`);
  }
}

// ---------- Сайттағы форма ----------
async function onSiteForm(request, env) {
  const cors = {
    "access-control-allow-origin": SITE_ORIGIN,
    "access-control-allow-methods": "POST",
    "access-control-allow-headers": "content-type",
    vary: "origin"
  };
  const reply = (status, body) => Response.json(body, { status, headers: cors });
  if (request.method === "OPTIONS") return new Response(null, { status: 204, headers: cors });
  if (request.method !== "POST") return reply(405, { ok: false });
  if (request.headers.get("origin") !== SITE_ORIGIN) return reply(403, { ok: false });

  let d;
  try { d = await request.json(); } catch (e) { return reply(400, { ok: false }); }
  if (!d || typeof d !== "object") return reply(400, { ok: false });
  if (d.website) return reply(200, { ok: true }); // көрінбейтін өріс: оны тек спам-боттар толтырады

  const f = (v, max) => (typeof v === "string" ? v.trim().slice(0, max) : "");
  const name = f(d.name, 100), phone = f(d.phone, 100), email = f(d.email, 200);
  if (!name || (!phone && !email)) return reply(400, { ok: false });

  const number = tag(await newNumber(env, "site"));
  try {
    await send(env, env.OWNER_CHAT_ID, [
      `Сайттан өтінім ${number}`.trim(),
      "Бұл адам ботта жоқ, төмендегі байланысына жазыңыз.",
      `Аты: ${name}`,
      `Телефон / Telegram: ${phone || "—"}`,
      `Email: ${email || "—"}`,
      `Не керек: ${f(d.service, 100) || "—"}`,
      "",
      f(d.message, 3000) || "—"
    ].join("\n"));
    return reply(200, { ok: true, number });
  } catch (e) {
    console.error(e.message);
    return reply(502, { ok: false });
  }
}
