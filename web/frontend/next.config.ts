import type { NextConfig } from "next";

const DEMO = process.env.NEXT_PUBLIC_DEMO === "1";

const nextConfig: NextConfig = {
  // 전시용 정적 빌드: ~/thatshoon/demos/build.sh 가 만들고 nginx 가 파일로 서빙한다.
  // 정적 빌드에는 redirects 와 middleware 가 없어 권한 확인은 AppShell 이 한다.
  ...(DEMO && { output: "export" }),
  // thatshoon.com 포트폴리오에 서브경로로 임베드 — nginx /intel1-ui → 이 앱(:3002).
  basePath: "/intel1-ui",
  allowedDevOrigins: ["192.168.123.26"],
  // 실시간 관제·로봇 제어·디버그를 '관리자 콘솔'(/console) 한 페이지로 통합.
  // 기존 경로는 콘솔로 리다이렉트(북마크·링크 보존).
  ...(!DEMO && { async redirects() {
    return [
      { source: "/map", destination: "/console", permanent: false },
      { source: "/control", destination: "/console", permanent: false },
      { source: "/debug", destination: "/console", permanent: false },
    ];
  } }),
};

export default nextConfig;
