import { DEMO, DEMO_PIDS } from "@/lib/demo";
import PatientDetail from "./PatientDetail";

// 전시용 정적 빌드에서만 환자별 페이지를 미리 만든다.
export function generateStaticParams() {
  return DEMO ? DEMO_PIDS.map((id) => ({ id })) : [];
}

export default function Page() {
  return <PatientDetail />;
}
