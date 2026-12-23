// 전시용 빌드(NEXT_PUBLIC_DEMO=1)에서 Flask 백엔드와 Firebase 를 대신하는 브라우저 안 데모 서버.
// 데이터와 응답 형식은 web/backend/demo_db.py, app.py, fb_read.py 를 따른다. 네트워크는 쓰지 않는다.
// 상태는 탭마다 sessionStorage 에 두고, 로봇 위치와 단계는 시각으로부터 계산한다.
import type { Role } from "@/lib/auth";

export const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";
/** 데모 환자 번호. 정적 빌드가 상세 페이지를 미리 만들 때도 쓴다. */
export const DEMO_PIDS = ["P-2026-0001", "P-2026-0002", "P-2026-0003", "P-2026-0004"];

type Dict = Record<string, unknown>;
type Point = { x: number; y: number; yaw: number };
type Injection = Dict & { 약품명: string; status: string };
type PatientNode = { info: Dict; vitals: Dict; visits: Dict[]; injections: Record<string, Injection>; intake_done: boolean };
type Mission = { id: string; action: string; mode?: string; params: Dict; status: string; ts: number };
/** from 에서 to 까지 t0 부터 ms 동안 이동한다. */
type Robot = { from: Point; to: Point; t0: number; ms: number; dockAfter: boolean; docked: boolean; mode: string; missions: Mission[]; battery: number };
type Message = { role: "user" | "bot"; text: string; ts: number };
type State = {
  role: Role;
  patients: Record<string, PatientNode>;
  robots: Record<string, Robot>;
  nurse: { phase: string; at: number };
  patrol: { stops: Point[]; rooms: string[]; idx: number; phase: string; at: number };
  chats: Record<string, { lang: string; started_at: number; updated_at: number; messages: Message[] }>;
  display: string;
  seq: number;
};

const HOME: Record<string, Point> = {
  robot3: { x: -0.41, y: -1.18, yaw: 0.3 },
  robot6: { x: -0.3, y: -3.37, yaw: -0.05 },
};
const TARGETS: Record<string, Point & { label: string; dock_after?: boolean }> = {
  t101_1: { label: "101호 1번", x: -4.5975, y: -0.5538, yaw: 2.8159 },
  t101_2: { label: "101호 2번", x: -4.3001, y: -1.3089, yaw: -2.8174 },
  t102_1: { label: "102호 1번", x: -4.1648, y: -3.3538, yaw: -2.9315 },
  pharmacy: { label: "약품실", x: -0.3028, y: -3.3757, yaw: -0.0545 },
  dock: { label: "Docking Station", x: -0.3542, y: -0.119, yaw: -0.0042, dock_after: true },
  home: { label: "홈", x: -0.4144, y: -1.1835, yaw: 0.2983, dock_after: true },
};
const ROOMS: Record<string, { patient: string }> = {
  "101-A": { patient: "P-2026-0001" },
  "101-B": { patient: "P-2026-0002" },
  "102-A": { patient: "P-2026-0003" },
};
const MOVE_MS = 5000;

function patient(
  [성명, 생년월일, 성별, 혈액형, 과, 주치의, 병실, 약, 음식]: (string | null)[],
  [수축기혈압, 이완기혈압, 맥박, 호흡, 체온, SpO2]: number[],
  cc: string,
  injections: [string, string, string, string, string][],
  intake_done = true,
): PatientNode {
  const vitals = { 수축기혈압, 이완기혈압, 맥박, 호흡, 체온, SpO2 };
  return {
    info: { 성명, 생년월일, 성별, 혈액형, "주 진료과": 과, 주치의, 병실, "약물 알레르기": 약, "음식_기타 알레르기": 음식 },
    vitals,
    visits: [{ 방문일: "2026-06-12", "주호소(CC)": cc, ...vitals, 통증점수: 2, 낙상위험: "중", 의식상태: "명료" }],
    injections: Object.fromEntries(injections.map(([약품명, 용량, 투약경로, 투약시간, status], i) =>
      [`inj${i + 1}`, { 약품명, 용량, 투약경로, 투약시간, status }])),
    intake_done,
  };
}

function seed(): State {
  const now = Date.now();
  const robot = (ns: string, battery: number): Robot => ({
    from: HOME[ns], to: HOME[ns], t0: now, ms: 0, dockAfter: true, docked: true, mode: "idle", missions: [], battery,
  });
  return {
    role: "patient",
    patients: {
      "P-2026-0001": patient(["김영희", "1958-03-12", "여", "A+", "내분비내과", "이준호", "101", "페니실린", null],
        [132, 84, 78, 18, 36.7, 98], "어지러움·고혈당",
        [["인슐린 주사", "10 IU", "피하주사", "08:00", "confirmed"], ["비타민 주사", "1 amp", "정맥주사", "14:00", "pending"]]),
      "P-2026-0002": patient(["박철수", "1971-11-05", "남", "O+", "정형외과", "최영민", "101", null, "땅콩"],
        [124, 79, 72, 16, 36.5, 99], "우측 슬관절 통증", [["진통제", "50 mg", "근육주사", "09:00", "confirmed"]]),
      "P-2026-0003": patient(["이순자", "1949-07-21", "여", "B+", "호흡기내과", "정다은", "102", null, null],
        [141, 88, 84, 20, 37.1, 95], "기침·호흡곤란",
        [["스테로이드 주사", "4 mg", "정맥주사", "10:00", "pending"], ["항생제", "1 g", "정맥주사", "16:00", "pending"]]),
      "P-2026-0004": patient(["정민호", "1985-02-14", "남", "AB+", "소화기내과", "이준호", "102", null, null],
        [118, 75, 68, 15, 36.4, 99], "상복부 통증", [["수액", "1 L", "정맥주사", "08:30", "confirmed"]], false),
    },
    robots: { robot3: robot("robot3", 87), robot6: robot("robot6", 73) },
    nurse: { phase: "idle", at: 0 },
    patrol: { stops: [], rooms: [], idx: -1, phase: "idle", at: 0 },
    chats: {
      sess_demo1: {
        lang: "ko", started_at: now - 60000, updated_at: now - 59000,
        messages: [
          { role: "user", text: "운영시간이 어떻게 되나요?", ts: now - 60000 },
          { role: "bot", text: "평일은 09:00~18:00, 토요일은 09:00~13:00에 운영합니다. 일요일과 공휴일은 휴진입니다.", ts: now - 59000 },
        ],
      },
    },
    display: "P-2026-0001",
    seq: 0,
  };
}

// 저장 형식이 바뀌면 키의 숫자를 올린다.
const KEY = "medicart-demo-1";
let state: State | null = null;
function load(): State {
  if (!state) {
    try { state = JSON.parse(sessionStorage.getItem(KEY) || "null"); } catch { /* 저장소 차단 */ }
    state ??= seed();
  }
  return state;
}
function save() {
  try { sessionStorage.setItem(KEY, JSON.stringify(state)); } catch { /* 저장소 차단: 탭 메모리만 사용 */ }
}

// ── 로봇 ────────────────────────────────────────────────────────────────────
function progress(r: Robot, now: number): number {
  return r.ms ? Math.min(1, (now - r.t0) / r.ms) : 1;
}
function pose(r: Robot, now: number): Point {
  const p = progress(r, now);
  if (p >= 1) return r.to;
  const dx = r.to.x - r.from.x, dy = r.to.y - r.from.y;
  return { x: r.from.x + dx * p, y: r.from.y + dy * p, yaw: Math.atan2(dy, dx) };
}
function moveTo(r: Robot, to: Point, now: number, dockAfter = false) {
  r.from = pose(r, now);
  r.to = { x: to.x, y: to.y, yaw: to.yaw ?? 0 };
  r.t0 = now; r.ms = MOVE_MS; r.dockAfter = dockAfter; r.docked = false;
}
function addMission(s: State, ns: string, action: string, params: Dict, mode: string | undefined, now: number): string {
  const id = `demo_${++s.seq}`;
  s.robots[ns].missions.unshift({ id, action, ...(mode && { mode }), params, status: "pending", ts: now });
  return id;
}

/** 시간이 지나 바뀌어야 할 단계를 넘긴다. 단계는 로봇이 도착했을 때만 바뀐다. */
function advance(s: State, now: number) {
  const { robot3, robot6 } = s.robots;
  for (const r of [robot3, robot6]) {
    if (progress(r, now) < 1) continue;
    if (r.dockAfter && !r.docked) { r.docked = true; r.mode = "idle"; }
    r.missions.forEach((m) => { if (now - m.ts > 1500) m.status = "done"; });
  }
  const n = s.nurse;
  const to = (phase: string) => { n.phase = phase; n.at = now; };
  if (n.phase === "tracking" && progress(robot6, now) >= 1) to("bed_arrived");
  else if (n.phase === "moving" && progress(robot6, now) >= 1) to("arrived");
  else if (n.phase === "returning" && progress(robot6, now) >= 1) to("done");
  else if (n.phase === "done" && now - n.at > 5000) to("idle");
  const p = s.patrol;
  if ((p.phase === "moving" || p.phase === "returning") && progress(robot3, now) >= 1) {
    p.phase = p.phase === "moving" ? "arrived" : "idle";
    p.at = now;
  }
}

function snapshot(s: State, ns: string, now: number) {
  const r = s.robots[ns];
  const moving = progress(r, now) < 1;
  const speed = Math.hypot(r.to.x - r.from.x, r.to.y - r.from.y) / (MOVE_MS / 1000);
  return {
    source: ns, pose: pose(r, now), vel: { lin: moving ? speed : 0, ang: 0 },
    battery: { pct: r.battery, voltage: 16.2 }, dock: { is_docked: r.docked },
    mode: r.mode, nurse_cart_phase: nursePhase(s, ns), online: true, stamp: now,
  };
}
/** 약품실로 가는 중("moving")은 실제 로봇도 idle 로 알린다. */
function nursePhase(s: State, ns: string): string {
  return ns !== "robot6" || s.nurse.phase === "moving" ? "idle" : s.nurse.phase;
}

// ── 환자 ────────────────────────────────────────────────────────────────────
const NUMERIC = new Set(["수축기혈압", "이완기혈압", "맥박", "호흡", "체온", "SpO2", "통증점수", "신장(cm)", "체중(kg)", "나이", "BMI"]);
const VISIT_VITALS = ["수축기혈압", "이완기혈압", "맥박", "호흡", "체온", "SpO2", "통증점수", "통증부위", "의식상태", "낙상위험"];
function clean(data: Dict): Dict {
  return Object.fromEntries(Object.entries(data || {})
    .filter(([k]) => !["patientId", "id", "등록번호"].includes(k))
    .map(([k, v]) => {
      const key = k.replace(/[/.#$[\]]/g, "_");
      const n = typeof v === "string" && v.trim() && NUMERIC.has(key) ? Number(v) : NaN;
      return [key, Number.isNaN(n) ? v : n];
    }));
}
const flat = (id: string, p: PatientNode) =>
  ({ id, ...p.info, ...p.vitals, visits: p.visits, intake: null, intake_done: p.intake_done });

/** app.py `_check_medicine` 의 직접 일치 부분. 데모의 약품 라벨은 처방 약품명을 그대로 쓴다. */
const sameMedicine = (prescription: string, text: string) => {
  const squash = (v: string) => v.toLowerCase().replace(/\s+/g, "");
  return !!squash(prescription) && squash(text).includes(squash(prescription));
};

// ── 안내 챗봇: 실제 서비스는 Ollama 로 답한다. 데모는 같은 병원 안내 정보에서 고른 문장으로 답한다. ──
const TOPICS: [string, RegExp][] = [
  ["reception", /접수|reception|挂号|受付/i],
  ["dept", /진료과|내과|외과|소아|department|clinic|科/i],
  ["hours", /시간|언제|hour|open|时间|時間/i],
  ["toilet", /화장실|restroom|toilet|洗手间|卫生间|トイレ/i],
  ["pharmacy", /약국|pharmacy|药房|薬局/i],
  ["parking", /주차|park|停车|駐車/i],
  ["er", /응급|emergency|急诊|救急/i],
];
const ANSWERS: Record<string, Record<string, string>> = {
  ko: {
    reception: "접수처는 1층 입구에서 직진 20m 정면에 있습니다.",
    dept: "내과는 2층 201호, 정형외과는 3층 301호, 소아과는 2층 205호입니다.",
    hours: "평일은 09:00~18:00, 토요일은 09:00~13:00에 운영합니다. 일요일과 공휴일은 휴진입니다.",
    toilet: "화장실은 각 층 엘리베이터 옆에 있습니다.",
    pharmacy: "약국은 1층 출구 옆에 있습니다.",
    parking: "주차장은 지하 1~2층이며 2시간 무료입니다.",
    er: "응급실은 1층 우측에 있고 24시간 운영합니다.",
    other: "안내데스크에 문의해주세요.",
  },
  en: {
    reception: "Reception is 20m straight ahead from the 1st floor entrance.",
    dept: "Internal Medicine is 2F Room 201, Orthopedics is 3F Room 301, and Pediatrics is 2F Room 205.",
    hours: "We are open weekdays 09:00-18:00 and Saturday 09:00-13:00. We are closed on Sundays and holidays.",
    toilet: "Restrooms are next to the elevator on each floor.",
    pharmacy: "The pharmacy is next to the 1st floor exit.",
    parking: "Parking is on B1-B2, free for 2 hours.",
    er: "Emergency is on the right side of the 1st floor, open 24 hours.",
    other: "Please ask at the information desk.",
  },
  zh: {
    reception: "挂号处在1楼入口直行20米处。",
    dept: "内科在2楼201室，整形外科在3楼301室，儿科在2楼205室。",
    hours: "工作日09:00~18:00，周六09:00~13:00，周日及节假日休息。",
    toilet: "洗手间在每层电梯旁边。",
    pharmacy: "药房在1楼出口旁边。",
    parking: "停车场在地下1~2层，免费2小时。",
    er: "急诊室在1楼右侧，24小时运营。",
    other: "请在服务台询问。",
  },
  ja: {
    reception: "受付は1階入口から直進20mです。",
    dept: "内科は2階201号室、整形外科は3階301号室、小児科は2階205号室です。",
    hours: "平日は09:00~18:00、土曜は09:00~13:00です。日曜・祝日は休診です。",
    toilet: "トイレは各階エレベーター横にあります。",
    pharmacy: "薬局は1階出口横にあります。",
    parking: "駐車場は地下1〜2階で、2時間無料です。",
    er: "救急室は1階右側にあり、24時間営業です。",
    other: "インフォメーションデスクにお問い合わせください。",
  },
};

// ── 요청 처리 ───────────────────────────────────────────────────────────────
function handle(s: State, method: string, url: URL, body: Dict, now: number): [number, unknown] {
  const path = url.pathname.replace(/^\/api/, "");
  const ok = (extra: Dict = {}): [number, unknown] => [200, { ok: true, ...extra }];
  const bad = (status: number, error: string): [number, unknown] => [status, { ok: false, error }];
  const nsOf = (v: unknown) => (v === "robot6" ? "robot6" : "robot3");

  if (path === "/me") return [200, { authed: s.role !== "patient", role: s.role }];
  if (path === "/login") { s.role = body.password === "rokey12345" ? "admin" : "staff"; return ok({ role: s.role }); }
  if (path === "/logout") { s.role = "patient"; return ok(); }
  if (path === "/intake") return ok({ id: `demo_${++s.seq}` });
  if (path === "/amrs") return [200, Object.fromEntries(Object.keys(s.robots).map((ns) => [ns, snapshot(s, ns, now)]))];
  if (path === "/rooms") return [200, { rooms: ROOMS }];
  if (path === "/targets") return [200, { targets: TARGETS }];
  if (path === "/map") return [200, { available: true, resolution: 0.05, origin: [-5.59, -4.58, 0] }];
  if (path === "/ocr") return bad(503, "데모에는 글자 인식 서버가 없습니다");
  if (path === "/mode") return ok();

  if (path === "/patients") return [200, Object.entries(s.patients).map(([id, p]) => flat(id, p))];
  const pm = path.match(/^\/patients\/([^/]+)(?:\/(visits|intake_status|injections)(?:\/([^/]+)\/(verify|confirm))?)?$/);
  if (pm) {
    const [, pid, part, injId, act] = pm;
    const p = s.patients[pid];
    if (!p) return bad(404, "not found");
    if (part === "visits") {
      const visit = { ...clean(body), 등록번호: pid } as Dict;
      p.visits.unshift(visit);
      VISIT_VITALS.forEach((k) => { if (k in visit) p.vitals[k] = visit[k]; });
      return ok({ patientId: pid, visit });
    }
    if (part === "intake_status") { p.intake_done = body.status === "done"; return ok({ pid, status: body.status as string }); }
    if (part === "injections") {
      if (!injId) return [200, p.injections];
      const inj = p.injections[injId];
      if (!inj) return bad(404, "not found");
      const match = act === "confirm" || sameMedicine(String(body.prescription ?? ""), String(body.ocr_text ?? ""));
      inj.status = match ? "confirmed" : "mismatch";
      return ok({ match, status: inj.status, reason: match ? `'${inj.약품명}' 직접 확인됨` : `'${inj.약품명}'을(를) OCR 텍스트에서 확인할 수 없습니다` });
    }
    if (method === "PUT") {
      Object.assign(p.info, clean(body.info as Dict));
      Object.assign(p.vitals, clean(body.vitals as Dict));
    }
    return [200, flat(pid, p)];
  }

  if (path === "/display/current") {
    if (method === "POST") s.display = String(body.pid);
    return ok({ pid: s.display });
  }
  if (path === "/identify/verify") {
    const pid = String(body.pid), room = String(body.room ?? "");
    const assigned = ROOMS[room]?.patient ?? "";
    const name = (id: string) => (s.patients[id]?.info.성명 as string) ?? "";
    const status = !s.patients[pid] ? "unregistered" : !assigned ? "ok_no_room" : assigned === pid ? "identified" : "mismatch";
    return [200, { status, pid, room, patient_name: name(pid), assigned_patient: assigned, assigned_name: name(assigned) }];
  }

  const mm = path.match(/^\/robots\/(robot3|robot6)\/missions(\/clear)?$/);
  if (mm) {
    const [, ns, clear] = mm;
    const r = s.robots[ns];
    if (clear) { r.missions = []; return ok(); }
    if (method === "GET") return [200, { missions: r.missions }];
    const action = String(body.action), params = (body.params ?? {}) as Dict, mode = body.mode as string | undefined;
    const id = addMission(s, ns, action, params, mode, now);
    if (action === "goto") moveTo(r, params as unknown as Point, now, !!params.dock_after);
    else if (action === "dock") moveTo(r, HOME[ns], now, true);
    else if (action === "undock") { r.docked = false; r.dockAfter = false; }
    else if (action === "start") r.mode = mode ?? "idle";
    else if (action === "stop" || action === "clear") r.mode = "idle";
    if (action === "goto" && ns === "robot3") s.patrol.phase = "idle";   // 순회 중 '홈 복귀'
    return ok({ id });
  }

  if (path === "/nurse_cart/phase") return [200, { phase: nursePhase(s, nsOf(url.searchParams.get("ns"))) }];
  if (path.startsWith("/nurse_cart/")) {
    const r = s.robots.robot6;
    const go = (phase: string, to: Point, dock = false) => { s.nurse = { phase, at: now }; moveTo(r, to, now, dock); };
    if (path.endsWith("/start")) {
      addMission(s, "robot6", "nurse_cart_mission", {}, undefined, now);
      go("moving", TARGETS.pharmacy); r.mode = "round";
    } else if (path.endsWith("/ocr_done")) go("tracking", TARGETS.t102_1);
    else go("returning", HOME.robot6, true);
    return ok();
  }

  if (path === "/patrol/phase") {
    const p = s.patrol;
    return [200, { phase: p.phase, stop: p.idx >= 0 ? { idx: p.idx, room: p.rooms[p.idx], ts: p.at } : {} }];
  }
  if (path === "/patrol/start") {
    const stops = (body.stops ?? []) as (Point & { room: string })[];
    if (!stops.length) return bad(400, "stops required");
    addMission(s, "robot3", "patrol_intake_mission", {}, undefined, now);
    s.patrol = { stops, rooms: stops.map((v) => v.room), idx: 0, phase: "moving", at: now };
    moveTo(s.robots.robot3, stops[0], now); s.robots.robot3.mode = "patrol";
    return ok({ id: `demo_${s.seq}` });
  }
  if (path === "/patrol/advance") {
    const p = s.patrol;
    const next = p.stops[p.idx + 1];
    if (next) { p.idx += 1; p.phase = "moving"; } else p.phase = "returning";
    moveTo(s.robots.robot3, next ?? HOME.robot3, now, !next);
    return ok();
  }

  if (path === "/cs_chat") {
    const messages = body.messages as { content: string }[];
    const text = messages[messages.length - 1].content, lang = String(body.lang);
    const topic = TOPICS.find(([, re]) => re.test(text))?.[0] ?? "other";
    const reply = (ANSWERS[lang] ?? ANSWERS.ko)[topic];
    const chat = (s.chats[String(body.session_id)] ??= { lang, started_at: now, updated_at: now, messages: [] });
    chat.lang = lang; chat.updated_at = now;
    chat.messages.push({ role: "user", text, ts: now }, { role: "bot", text: reply, ts: now });
    return ok({ reply });
  }
  if (path === "/cs_logs") {
    const sessions = Object.entries(s.chats).map(([id, c]) => ({ id, ...c, count: c.messages.length }))
      .sort((a, b) => b.updated_at - a.updated_at);
    return [200, { sessions }];
  }
  return bad(404, `demo: ${method} ${path}`);
}

export async function demoFetch(path: string, init: RequestInit = {}): Promise<Response> {
  const s = load(), now = Date.now();
  advance(s, now);
  const body = typeof init.body === "string" ? JSON.parse(init.body) : {};
  const [status, data] = handle(s, init.method ?? "GET", new URL(path, "http://demo"), body, now);
  save();
  return new Response(JSON.stringify(data), { status, headers: { "Content-Type": "application/json" } });
}

export type EventStream = Pick<EventSource, "close" | "onopen" | "onerror" | "onmessage">;

/** /api/stream 대역: 두 로봇의 상태를 1초에 두 번 보낸다. 알림(/api/alerts)은 데모에 없다. */
export function demoStream(path: string): EventStream {
  const es: EventStream = { onopen: null, onerror: null, onmessage: null, close: () => clearInterval(timer) };
  const call = (fn: unknown, ev: Event) => (fn as ((e: Event) => void) | null)?.(ev);
  const send = () => {
    if (document.hidden) return;
    const s = load(), now = Date.now();
    advance(s, now);
    for (const ns of Object.keys(s.robots)) {
      call(es.onmessage, new MessageEvent("message", { data: JSON.stringify(snapshot(s, ns, now)) }));
    }
  };
  setTimeout(() => call(es.onopen, new Event("open")), 0);
  const timer = path === "/api/stream" ? setInterval(send, 500) : undefined;
  return es;
}
