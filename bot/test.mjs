// Іске қосу: node --test bot/test.mjs  (Telegram-ға шынымен хабар жібермейді)
import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const src = await readFile(new URL("./worker.js", import.meta.url), "utf8");
const worker = (await import("data:text/javascript;base64," + Buffer.from(src).toString("base64"))).default;
const env = { BOT_TOKEN: "TEST", WEBHOOK_SECRET: "s3cret", OWNER_CHAT_ID: "1" };
let calls, failFor;
globalThis.fetch = async (url, o) => {
  const c = { method: url.split("/").pop(), ...JSON.parse(o.body) };
  calls.push(c);
  const ok = !(failFor && String(c.chat_id) === failFor);
  return Response.json(ok ? { ok, result: { username: "demo_bot" } } : { ok, description: "blocked" });
};
console.error = () => {};
test.beforeEach(() => { calls = []; failFor = null; });

const hook = (update, secret = "s3cret") => worker.fetch(new Request("https://w.dev/telegram", {
  method: "POST", headers: { "x-telegram-bot-api-secret-token": secret }, body: JSON.stringify(update) }), env);
const msg = (id, extra, from = {}) => ({ message: { message_id: 7, chat: { id, type: "private" }, from: { id, first_name: "Айдос", ...from }, ...extra } });
const botSaid = (text) => ({ text, from: { is_bot: true } });
const form = (body, origin = "https://bastau-team.github.io", method = "POST") => worker.fetch(new Request("https://w.dev/lead", {
  method, headers: { origin }, body: method === "POST" ? JSON.stringify(body) : undefined }), env);

test("бөгде сұраныс қабылданбайды", async () => {
  assert.equal((await hook(msg(5, { text: "/start" }), "wrong")).status, 403);
  assert.equal((await worker.fetch(new Request("https://w.dev/setup?key=x"), env)).status, 403);
  assert.equal((await worker.fetch(new Request("https://w.dev/setup"), { ...env, WEBHOOK_SECRET: undefined })).status, 403);
  assert.equal(calls.length, 0);
});
test("setup webhook қояды", async () => {
  const r = await worker.fetch(new Request("https://w.dev/setup?key=s3cret"), env);
  assert.match(await r.text(), /@demo_bot/);
  assert.equal(calls[0].url, "https://w.dev/telegram");
  assert.equal(calls[0].secret_token, "s3cret");
});
test("толық жол: тіл → қызмет → өтінім → жауап", async () => {
  for (const lang of ["kk", "ru", "en"]) {
    calls = [];
    await hook(msg(5, { text: "/start" }));
    assert.equal(calls[0].reply_markup.inline_keyboard[0].length, 3);
    await hook({ callback_query: { id: "q", data: `l:${lang}`, message: { chat: { id: 5 } } } });
    assert.equal(calls.at(-1).reply_markup.inline_keyboard.length, 5);
    await hook({ callback_query: { id: "q", data: `s:${lang}:bot`, message: { chat: { id: 5 } } } });
    const prompt = calls.at(-1);
    assert.equal(prompt.reply_markup.force_reply, true);
    calls = [];
    await hook(msg(5, { text: "Кафеге бот керек", reply_to_message: botSaid(prompt.text) }, { username: "aidos" }));
    assert.equal(calls.length, 2);
    assert.equal(calls[0].chat_id, "1");
    assert.match(calls[0].text, new RegExp(`^Жаңа өтінім · ID 5 · ${lang}\n`));
    assert.match(calls[0].text, /@aidos[\s\S]*Не керек: Telegram[\s\S]*Кафеге бот керек/);
    const lead = calls[0].text; calls = [];
    await hook(msg(1, { text: "Сәлем!", reply_to_message: botSaid(lead) }));
    assert.equal(calls[0].method, "copyMessage");
    assert.equal(calls[0].chat_id, "5");
  }
});
test("сайттан келген сілтеме бірден қызметке апарады", async () => {
  await hook(msg(5, { text: "/start ru_site" }));
  assert.match(calls[0].text, /^Сайт\n\nОпишите/);
});
test("username жоқ болса, нөмір сұралады; нөмір иесіне жетеді", async () => {
  await hook({ callback_query: { id: "q", data: "s:kk:site", message: { chat: { id: 5 } } } });
  const p = calls.at(-1).text; calls = [];
  await hook(msg(5, { text: "Сайт", reply_to_message: botSaid(p) }));
  assert.equal(calls.at(-1).reply_markup.keyboard[0][0].request_contact, true);
  calls = [];
  await hook(msg(5, { contact: { user_id: 5, phone_number: "+77000000000" } }));
  assert.match(calls[0].text, /Телефон: \+77000000000/);
});
test("бөтен адам клиентке жаза алмайды, жалған ID өтпейді", async () => {
  await hook(msg(6, { text: "hi", reply_to_message: botSaid("Жаңа өтінім · ID 5 · kk\nx") }));
  assert.ok(calls.every((c) => c.chat_id !== "5"));
  calls = [];
  await hook(msg(6, { text: "Жаңа өтінім · ID 999 · kk" }));
  const lead = calls[0].text; calls = [];
  await hook(msg(1, { text: "жауап", reply_to_message: botSaid(lead) }));
  assert.equal(calls[0].chat_id, "6");
});
test("сурет көшіріледі, жетпесе клиентке айтылады", async () => {
  await hook(msg(5, { photo: [{}] }));
  assert.deepEqual(calls.map((c) => c.method), ["sendMessage", "copyMessage", "sendMessage"]);
  calls = []; failFor = "1";
  await hook(msg(5, { text: "сәлем" }, { language_code: "en" }));
  assert.match(calls.at(-1).text, /^Sorry/);
});
test("/id чат нөмірін айтады", async () => {
  await hook({ message: { message_id: 1, text: "/id@demo_bot", chat: { id: -100, type: "group" }, from: { id: 3 } } });
  assert.match(calls[0].text, /-100$/);
});
test("сайт формасы", async () => {
  const good = { name: "Айгүл", phone: "@aigul", service: "Сайт", message: "Дүкен" };
  const r = await form(good);
  assert.equal(r.status, 200);
  assert.equal(r.headers.get("access-control-allow-origin"), "https://bastau-team.github.io");
  assert.match(calls[0].text, /Айгүл[\s\S]*@aigul[\s\S]*Дүкен/);
  assert.equal((await form(null, undefined, "OPTIONS")).status, 204);
  assert.equal((await form(good, "https://evil.example")).status, 403);
  assert.equal((await form({ name: "А" })).status, 400);
  assert.equal((await form(null)).status, 400);
  calls = [];
  assert.equal((await form({ ...good, website: "spam" })).status, 200);
  assert.equal(calls.length, 0);
  failFor = "1";
  assert.equal((await form(good)).status, 502);
});
