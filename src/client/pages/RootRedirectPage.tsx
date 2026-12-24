import { Navigate } from "react-router";

// 模板营销首页已删（模板遗留清理）：/ 直接进入工作台；
// 未登录时由 StudioRoute 的 authRequired 转登录页。
export function RootRedirectPage() {
  return <Navigate to="/studio" replace />;
}
