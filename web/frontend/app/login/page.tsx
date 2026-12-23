"use client";
import { useState } from "react";
import { useRouter } from "next/navigation";
import { login, logout } from "@/lib/api";
import { landingFor, ROLE_LABEL, type Role } from "@/lib/auth";

// 데모 MVP — 실제 로그인 대신 등급 버튼. 비번은 백엔드(rokey1234/rokey12345)에 매핑.
// (환자=비로그인, 의료진=staff, 관리자=admin)
const ROLES: { role: Role; pw: string | null; desc: string }[] = [
  { role: "patient", pw: null, desc: "문진 입력 · CS 챗봇 (비로그인)" },
  { role: "staff", pw: "rokey1234", desc: "환자 차트 · 투약 검증 · 회진" },
  { role: "admin", pw: "rokey12345", desc: "관제 콘솔 · 로봇 제어 · 디버그" },
];

export default function LoginPage() {
  const router = useRouter();
  const [busy, setBusy] = useState<Role | null>(null);

  async function enter(role: Role, pw: string | null) {
    setBusy(role);
    if (pw === null) {
      await logout().catch(() => {}); // 기존 세션 정리 → 비로그인(환자)
    } else {
      const got = await login(pw).catch(() => null);
      if (!got) { setBusy(null); return; }
    }
    router.replace(landingFor(role));
  }

  return (
    <div className="min-h-screen grid place-items-center p-6 bg-canvas">
      <div className="card w-full max-w-[420px] p-7 rise">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-xl bg-teal grid place-items-center shadow-[0_4px_14px_-4px_rgba(12,163,154,.6)]">
            <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="#fff" strokeWidth="2.4" strokeLinecap="round"><path d="M12 7v10M7 12h10" /></svg>
          </div>
          <div>
            <div className="font-bold text-[17px]">병동 관제</div>
            <div className="text-[12px] text-ink-3">WARD ASSIST ROBOT · MediCart</div>
          </div>
        </div>

        <p className="text-[13px] text-ink-2 mt-6 mb-1">등급을 선택해 입장하세요</p>
        <p className="text-[11.5px] text-ink-3 mb-4">데모 MVP — 클릭하면 해당 권한으로 바로 입장합니다.</p>

        <div className="flex flex-col gap-2.5">
          {ROLES.map(({ role, pw, desc }) => (
            <button
              key={role}
              onClick={() => enter(role, pw)}
              disabled={busy !== null}
              className="group flex items-center justify-between text-left p-4 rounded-xl border border-line hover:border-teal hover:bg-teal-soft transition-colors disabled:opacity-40"
            >
              <span>
                <span className="block font-semibold text-[15px]">{ROLE_LABEL[role]}</span>
                <span className="block text-[12px] text-ink-3 mt-0.5">{desc}</span>
              </span>
              <span className="text-teal-600 text-[13px] font-semibold whitespace-nowrap">
                {busy === role ? "입장 중…" : "입장 →"}
              </span>
            </button>
          ))}
        </div>

        <p className="text-[11px] text-ink-3 mt-5 text-center">포트폴리오 전시용 데모 · 실제 환자 데이터 아님</p>
      </div>
    </div>
  );
}
