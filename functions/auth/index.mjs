// Sign-in relay. Neon Auth keeps its session in a cookie, but iPhones block cookies
// between github.io and Neon. This passes the session in a header instead.
const base = process.env.NEON_AUTH_BASE_URL;
const origins = (process.env.ALLOWED_ORIGINS || "https://vengngy-s.github.io").split(",");
const cookie = "__Secure-neon-auth.session_token";
const routes = new Set(["GET /get-session", ...["sign-up/email", "sign-in/email", "sign-out", "email-otp/verify-email", "email-otp/send-verification-otp", "email-otp/reset-password", "change-password", "update-user"].map((p) => "POST /" + p)]);

const relay = {
  async fetch(request) {
    const origin = request.headers.get("origin");
    if (!origins.includes(origin)) return new Response("Forbidden", { status: 403 });
    const headers = { "access-control-allow-origin": origin, "access-control-allow-headers": "authorization,content-type", "access-control-allow-methods": "GET,POST", "access-control-max-age": "86400", "cache-control": "no-store", vary: "origin" };
    if (request.method === "OPTIONS") return new Response(null, { status: 204, headers });
    const reply = (status, body) => Response.json(body, { status, headers });
    const path = new URL(request.url).pathname;
    if (!routes.has(request.method + " " + path)) return reply(404, { code: "NOT_FOUND" });
    const session = (request.headers.get("authorization") || "").replace(/^Bearer /, "");
    if (session && !/^[\w.%~+/=-]{20,500}$/.test(session)) return reply(401, { code: "UNAUTHORIZED" });
    const body = request.method === "POST" ? await request.text() : undefined;
    if (body && body.length > 5000) return reply(413, { code: "TOO_LARGE" });
    try {
      const upstream = await fetch(base + path, {
        method: request.method, body, redirect: "manual",
        headers: { origin, "content-type": "application/json", "user-agent": request.headers.get("user-agent") || "", ...(session && { cookie: cookie + "=" + session }) },
      });
      const set = upstream.headers.getSetCookie().find((c) => c.startsWith(cookie + "="));
      return reply(upstream.status, {
        data: await upstream.json().catch(() => null),
        session: set ? set.slice(cookie.length + 1).split(";")[0] : undefined,
        jwt: upstream.headers.get("set-auth-jwt") || undefined,
      });
    } catch {
      return reply(502, { code: "UNAVAILABLE" });
    }
  },
};

export default relay;
