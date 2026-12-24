import { useState, type FormEvent } from "react";
import { useNavigate } from "react-router";
import { ensureValidEmail } from "wasp/auth/validation";
import { login } from "wasp/client/auth";
import { Link as WaspRouterLink, routes } from "wasp/client/router";
import { useRedirectIfLoggedIn } from "./hooks/useRedirectIfLoggedIn";

export function LoginPage() {
  useRedirectIfLoggedIn();
  const navigate = useNavigate();
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState("");
  const [invalidField, setInvalidField] = useState<"email" | "password" | null>(
    null,
  );

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (isSubmitting) return;

    const fields = event.currentTarget.elements;
    const emailInput = fields.namedItem("email") as HTMLInputElement;
    const email = emailInput.value.trim();
    const password = fields.namedItem("password") as HTMLInputElement;
    setError("");
    setInvalidField(null);

    try {
      ensureValidEmail({ email });
    } catch {
      setError(email ? "请输入有效的邮箱地址。" : "请输入邮箱地址。");
      setInvalidField("email");
      emailInput.focus();
      return;
    }
    if (!password.value) {
      setError("请输入密码。");
      setInvalidField("password");
      password.focus();
      return;
    }

    setIsSubmitting(true);
    try {
      await login({ email, password: password.value });
      navigate(routes.StudioRoute.to);
    } catch (error) {
      const statusCode =
        error && typeof error === "object" && "statusCode" in error
          ? error.statusCode
          : undefined;
      setError(
        statusCode === 401
          ? "邮箱或密码不正确"
          : "暂时无法登录，请稍后重试。",
      );
    } finally {
      setIsSubmitting(false);
    }
  }

  return (
    <main className="wl-auth">
      <form className="wl-auth-card" onSubmit={handleSubmit} noValidate>
        <h1>登录物料工坊</h1>
        <label htmlFor="login-email">邮箱</label>
        <input
          id="login-email"
          name="email"
          type="text"
          inputMode="email"
          autoComplete="username"
          required
          disabled={isSubmitting}
          aria-invalid={invalidField === "email" || undefined}
          aria-describedby={
            invalidField === "email" ? "login-error" : undefined
          }
        />
        <label htmlFor="login-password">密码</label>
        <input
          id="login-password"
          name="password"
          type="password"
          autoComplete="current-password"
          required
          disabled={isSubmitting}
          aria-invalid={invalidField === "password" || undefined}
          aria-describedby={
            invalidField === "password" ? "login-error" : undefined
          }
        />
        {error && (
          <p id="login-error" className="wl-error" role="alert">
            {error}
          </p>
        )}
        <button className="wl-primary" type="submit" disabled={isSubmitting}>
          {isSubmitting ? "登录中…" : "登录"}
        </button>
        {import.meta.env.REACT_APP_WULIAO_LOCAL_DEMO !== "true" && (
          <>
            <p>
              还没有账号？
              <WaspRouterLink to={routes.SignupRoute.to}>去注册</WaspRouterLink>
            </p>
            <p>
              <WaspRouterLink to={routes.RequestPasswordResetRoute.to}>忘记密码？</WaspRouterLink>
            </p>
          </>
        )}
      </form>
    </main>
  );
}
