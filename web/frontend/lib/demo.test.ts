import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { DEMO_PIDS, demoFetch, demoStream } from "./demo";

const get = async (path: string) => (await demoFetch(path)).json();
const post = async (path: string, body: object = {}) =>
  (await demoFetch(path, { method: "POST", body: JSON.stringify(body) })).json();

beforeEach(() => { vi.useFakeTimers(); });
afterEach(() => { vi.useRealTimers(); });

test("순회 문진: 병상마다 도착하고 끝나면 도킹한다", async () => {
  const { targets } = await get("/api/targets");
  const stops = [{ ...targets.t101_1, room: "101-A" }, { ...targets.t101_2, room: "101-B" }];
  await post("/api/patrol/start", { ns: "robot3", stops });
  for (const idx of [0, 1]) {
    expect((await get("/api/patrol/phase?ns=robot3")).phase).not.toBe("arrived");
    vi.advanceTimersByTime(5100);
    expect(await get("/api/patrol/phase?ns=robot3")).toMatchObject({ phase: "arrived", stop: { idx } });
    await post("/api/patrol/advance", { ns: "robot3" });
  }
  expect((await get("/api/patrol/phase?ns=robot3")).phase).toBe("returning");
  vi.advanceTimersByTime(5100);
  expect((await get("/api/patrol/phase?ns=robot3")).phase).toBe("idle");
  expect((await get("/api/amrs")).robot3.dock.is_docked).toBe(true);
});

test("간호사 투약: 약품실, 추종, 병상, 복귀 순서로 넘어간다", async () => {
  const phase = async () => (await get("/api/nurse_cart/phase?ns=robot6")).phase;
  await post("/api/nurse_cart/start");
  expect(await phase()).toBe("idle");
  vi.advanceTimersByTime(5100); expect(await phase()).toBe("arrived");
  await post("/api/nurse_cart/ocr_done"); expect(await phase()).toBe("tracking");
  vi.advanceTimersByTime(5100); expect(await phase()).toBe("bed_arrived");
  await post("/api/nurse_cart/round_done"); expect(await phase()).toBe("returning");
  vi.advanceTimersByTime(5100); expect(await phase()).toBe("done");
  vi.advanceTimersByTime(5100); expect(await phase()).toBe("idle");
});

test("환자, 투약 검증, 역할", async () => {
  expect((await get("/api/patients")).map((p: { id: string }) => p.id)).toEqual(DEMO_PIDS);
  const verify = (ocr_text: string) =>
    post("/api/patients/P-2026-0003/injections/inj2/verify", { ocr_text, prescription: "항생제" });
  expect((await verify("비타민")).match).toBe(false);
  expect((await verify("항생제 1 g")).match).toBe(true);
  await post("/api/patients/P-2026-0001/visits", { 수축기혈압: "150", 방문일: "2026-12-23" });
  expect((await get("/api/patients/P-2026-0001")).수축기혈압).toBe(150);
  expect((await demoFetch("/api/patients/P-2026-9999")).status).toBe(404);
  await post("/api/login", { password: "rokey12345" });
  expect((await get("/api/me")).role).toBe("admin");
});

test("상태 스트림은 두 로봇을 보내고 닫으면 멈춘다", () => {
  const seen: string[] = [];
  const es = demoStream("/api/stream");
  es.onmessage = ((e: MessageEvent) => seen.push(JSON.parse(e.data).source)) as EventSource["onmessage"];
  vi.advanceTimersByTime(600);
  expect(seen).toEqual(["robot3", "robot6"]);
  es.close(); vi.advanceTimersByTime(2000);
  expect(seen).toHaveLength(2);
});
