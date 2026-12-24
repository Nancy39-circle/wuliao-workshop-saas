import { useEffect, useMemo } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import { logout, useAuth } from "wasp/client/auth";
import { useCurrentTeam, type ProductTeamContext } from "../teams/useCurrentTeam";
import "./ProductShell.css";
import { routes } from "wasp/client/router";
import { Toaster } from "../client/components/ui/toaster";
import "./Main.css";
import { NavBar } from "./components/NavBar/NavBar";
import {
  demoNavigationitems,
  marketingNavigationItems,
} from "./components/NavBar/constants";
import { CookieConsentBanner } from "./components/cookie-consent/Banner";

/**
 * use this component to wrap all child components
 * this is useful for templates, themes, and context
 */
export function App() {
  const location = useLocation();
  const isMarketingPage = useMemo(() => {
    return (
      location.pathname === routes.LandingPageRoute.to ||
      location.pathname === routes.PricingPageRoute.to
    );
  }, [location]);

  const navigationItems = isMarketingPage
    ? marketingNavigationItems
    : demoNavigationitems;

  const shouldDisplayAppNavBar = useMemo(() => {
    return (
      location.pathname !== routes.LoginRoute.build() &&
      location.pathname !== routes.SignupRoute.build()
    );
  }, [location]);

  const isAdminDashboard = useMemo(() => {
    return location.pathname.startsWith(routes.AdminRoute.to);
  }, [location]);

  useEffect(() => {
    if (location.hash) {
      const id = location.hash.replace("#", "");
      const element = document.getElementById(id);
      if (element) {
        element.scrollIntoView();
      }
    }
  }, [location]);

  const isLogin = location.pathname === routes.LoginRoute.to;
  const isProductPage = [routes.StudioRoute.to, routes.StudioExportsRoute.to, routes.TeamRoute.to]
    .some((path) => path === location.pathname);

  return (
    <>
      {isLogin ? (
        <div className="wl-product"><ProductHeader /><Outlet /></div>
      ) : isProductPage ? (
        <ProductWorkspace />
      ) : (
      <div className="bg-background text-foreground min-h-screen">
        {isAdminDashboard ? (
          <Outlet />
        ) : (
          <>
            {shouldDisplayAppNavBar && (
              <NavBar navigationItems={navigationItems} />
            )}
            <div className="max-w-(--breakpoint-2xl) mx-auto">
              <Outlet />
            </div>
          </>
        )}
      </div>
      )}
      <Toaster position="bottom-right" />
      <CookieConsentBanner />
    </>
  );
}

function ProductHeader({ children }: { children?: React.ReactNode }) {
  return (
    <header className="wl-topbar">
      <div className="wl-brand">
        <span className="wl-logo" aria-hidden="true">物</span>
        <span>物料工坊<small>胸牌 · 座位卡 · 嘉宾证</small></span>
      </div>
      {children}
    </header>
  );
}

function ProductWorkspace() {
  const { data: user } = useAuth();
  const { teams, currentTeam, setCurrentTeam, isLoading, isError, refetch } = useCurrentTeam();
  const teamContext: ProductTeamContext = {
    teams,
    currentTeam,
    setCurrentTeam,
    isTeamLoading: isLoading,
    isTeamError: isError,
    refetchTeams: refetch,
  };

  return (
    <div className="wl-product">
      <ProductHeader>
        <nav className="wl-nav" aria-label="产品导航">
          <NavLink end to={routes.StudioRoute.to}>工作台</NavLink>
          <NavLink to={routes.StudioExportsRoute.to}>导出历史</NavLink>
          <NavLink to={routes.TeamRoute.to}>团队</NavLink>
        </nav>
        <div className="wl-account">
          {currentTeam ? (
            <select aria-label="当前团队" value={currentTeam.teamId} onChange={(event) => setCurrentTeam(event.target.value)}>
              {teams.map((team) => <option key={team.teamId} value={team.teamId}>{team.name}</option>)}
            </select>
          ) : isLoading ? (
            <span role="status">正在读取团队…</span>
          ) : isError ? (
            <div className="wl-topbar-team-error">
              <span role="alert">团队加载失败</span>
              <button type="button" onClick={() => void refetch()}>重试加载团队</button>
            </div>
          ) : (
            <span>暂无可用团队</span>
          )}
          {user && (
            <details>
              <summary>账户</summary>
              <div className="wl-account-panel">
                <div>{user.email}</div>
                <button className="wl-logout" type="button" onClick={() => void logout()}>退出登录</button>
              </div>
            </details>
          )}
        </div>
      </ProductHeader>
      <Outlet context={teamContext} />
    </div>
  );
}
