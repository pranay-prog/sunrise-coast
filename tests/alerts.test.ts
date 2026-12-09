import { describe, expect, it, vi } from "vitest";
import { composeEvening, composeMorning, type AlertScore, type Subscription } from "../lib/alerts";
import { handleUpdate, type BotStore } from "../lib/telegram-bot";
import type { Telegram } from "../lib/telegram";

const score = (slug: string, colour: number, label: AlertScore["label"] = colour >= 85 ? "Epic" : colour >= 65 ? "Great" : colour >= 45 ? "Good" : colour >= 25 ? "Fair" : "Poor"): AlertScore => ({
  slug,
  name: slug[0].toUpperCase() + slug.slice(1),
  colour,
  label,
  p_sun: 0.8,
  sunrise: "2026-12-11T00:40:00Z",
  peak_start: "2026-12-11T00:20:00Z",
});
const sub: Subscription = { chat_id: 1, spots: ["puri", "marina", "digha"], threshold: 65, morning_update: true };

describe("evening alert", () => {
  it("lists only my spots above the threshold, best first", () => {
    const { text, payload } = composeEvening(sub, [score("marina", 70), score("puri", 82), score("digha", 40), score("kanyakumari", 95)], "2026-12-11", null);
    expect(text).toContain("Puri 82");
    expect(text!.indexOf("Puri")).toBeLessThan(text!.indexOf("Marina"));
    expect(text).not.toContain("Digha");
    expect(text).not.toContain("Kanyakumari");
    expect(payload).toEqual({ scores: { marina: 70, puri: 82, digha: 40 }, alerted: ["puri", "marina"] });
  });
  it("stays silent when nothing qualifies but still logs the baseline", () => {
    const { text, payload } = composeEvening(sub, [score("puri", 50)], "2026-12-11", null);
    expect(text).toBeNull();
    expect(payload.scores).toEqual({ puri: 50 });
  });
  it("links spots when a public site URL is known, and escapes nothing unsafe", () => {
    const { text } = composeEvening(sub, [score("puri", 90)], "2026-12-11", "https://sunrise.example");
    expect(text).toContain('<a href="https://sunrise.example/spot/puri">Puri</a>');
  });
});

describe("morning update", () => {
  const evening = { scores: { puri: 82, marina: 70, digha: 40 }, alerted: ["puri", "marina"] };
  it("is silent when nothing changed much", () => {
    expect(composeMorning(sub, [score("puri", 80), score("marina", 72), score("digha", 45)], evening, null)).toBeNull();
  });
  it("reports drops below the threshold, new qualifiers and big moves", () => {
    const text = composeMorning(sub, [score("puri", 95), score("marina", 50), score("digha", 70)], evening, null)!;
    expect(text).toMatch(/Marina<\/b> dropped to 50/);
    expect(text).toMatch(/🆕 <b>Digha 70/);
    expect(text).toMatch(/⬆️ <b>Puri 95/);
  });
  it("respects the opt-out", () => {
    expect(composeMorning({ ...sub, morning_update: false }, [score("marina", 10)], evening, null)).toBeNull();
  });
});

describe("bot", () => {
  function setup(link: BotStore["link"] = async () => ({ spots: ["puri"], threshold: 65, morning_update: true })) {
    const sent: string[] = [];
    const tg: Telegram = { call: vi.fn(), send: async (_id, html) => void sent.push(html) };
    const store: BotStore = { link, status: async () => null, unsubscribe: async () => true, best: async () => [] };
    return { sent, tg, store };
  }
  const msg = (text: string) => ({ update_id: 1, message: { chat: { id: 42, type: "private" }, text } });

  it("links a valid /start token", async () => {
    const link = vi.fn(async () => ({ spots: ["puri", "marina"], threshold: 85, morning_update: false }));
    const { sent, tg, store } = setup(link);
    await handleUpdate(msg("/start 0123456789abcdef01234567"), tg, store, null);
    expect(link).toHaveBeenCalledWith("0123456789abcdef01234567", 42);
    expect(sent[0]).toContain("Alerts are on");
    expect(sent[0]).toContain("Puri Golden Beach, Marina Beach");
    expect(sent[0]).toContain("Epic (85+)");
  });
  it("explains an expired token", async () => {
    const { sent, tg, store } = setup(async () => null);
    await handleUpdate(msg("/start 0123456789abcdef01234567"), tg, store, null);
    expect(sent[0]).toContain("expired");
  });
  it("ignores group chats and malformed tokens are treated as plain /start", async () => {
    const link = vi.fn();
    const { sent, tg, store } = setup(link);
    await handleUpdate({ update_id: 2, message: { chat: { id: 1, type: "group" }, text: "/stop" } }, tg, store, null);
    await handleUpdate(msg("/start '; drop table"), tg, store, null);
    expect(link).not.toHaveBeenCalled();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toContain("Sunrise Coast");
  });
});
