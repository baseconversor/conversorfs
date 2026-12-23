import { readFileSync } from "node:fs";
import { join } from "node:path";

const PAGE_FILES = Object.freeze({
  main: "admin/painel/index.html",
  wheels: "admin/biblioteca-rodas/index.html",
  notifications: "admin/notificacoes/index.html",
  support: "admin/atendimentos/indexadm.html"
});

const PAGE_PATHS = Object.freeze({
  main: "/gestao",
  wheels: "/gestao/rodas",
  notifications: "/gestao/notificacoes",
  support: "/gestao/atendimento"
});

function getCookie(req, name) {
  const header = req.headers.cookie || "";
  for (const part of header.split(";")) {
    const item = part.trim();
    const separator = item.indexOf("=");
    if (separator < 0 || item.slice(0, separator) !== name) continue;
    try { return decodeURIComponent(item.slice(separator + 1)); }
    catch { return ""; }
  }
  return "";
}

function clearSessionCookie(res) {
  res.setHeader("Set-Cookie", "cfs_admin_session=; Path=/; SameSite=Lax; Secure; Max-Age=0");
}

function noCache(res) {
  res.setHeader("Cache-Control", "private, no-store, no-cache, max-age=0, must-revalidate");
  res.setHeader("Vary", "Cookie");
  res.setHeader("X-Robots-Tag", "noindex, nofollow, noarchive");
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "same-origin");
}

export default async function handler(req, res) {
  noCache(res);
  if (req.method !== "GET") {
    res.setHeader("Allow", "GET");
    return res.status(405).send("Method not allowed");
  }

  const page = typeof req.query?.page === "string" ? req.query.page : "main";
  const file = PAGE_FILES[page];
  const pagePath = PAGE_PATHS[page];
  if (!file || !pagePath) return res.status(404).send("Not found");

  const OWNER_USER_ID = "fe3797a8-4754-4e51-abc3-113113afe207";
  const supabaseUrl = process.env.SUPABASE_URL;
  const serviceKey = process.env.SUPABASE_SECRET_KEY;
  if (!supabaseUrl || !serviceKey) {
    return res.status(503).send("Área administrativa temporariamente indisponível.");
  }

  const token = getCookie(req, "cfs_admin_session");
  if (!token) {
    return res.redirect(302, "/login?next=" + encodeURIComponent(pagePath));
  }

  try {
    const authResponse = await fetch(supabaseUrl.replace(/\/$/, "") + "/auth/v1/user", {
      headers: {
        apikey: serviceKey,
        Authorization: "Bearer " + token
      },
      cache: "no-store"
    });

    if (!authResponse.ok) {
      clearSessionCookie(res);
      return res.redirect(302, "/login?next=" + encodeURIComponent(pagePath));
    }

    const user = await authResponse.json();
    if (!user?.id) {
      clearSessionCookie(res);
      return res.redirect(302, "/login?next=" + encodeURIComponent(pagePath));
    }

    if (user.id !== OWNER_USER_ID) {
      const tagUrl = new URL(supabaseUrl.replace(/\/$/, "") + "/rest/v1/user_tags");
      tagUrl.searchParams.set("select", "id");
      tagUrl.searchParams.set("user_id", "eq." + user.id);
      tagUrl.searchParams.set("tag", "eq.dono");
      tagUrl.searchParams.set("limit", "1");
      const tagResponse = await fetch(tagUrl, {
        headers: { apikey: serviceKey, Authorization: "Bearer " + serviceKey },
        cache: "no-store"
      });
      if (!tagResponse.ok) return res.status(503).send("Não foi possível validar a permissão administrativa.");
      const ownerTags = await tagResponse.json();
      if (!Array.isArray(ownerTags) || ownerTags.length === 0) return res.status(404).send("Not found");
    }

    const html = readFileSync(join(process.cwd(), file), "utf8");
    res.setHeader("Content-Type", "text/html; charset=utf-8");
    return res.status(200).send(html);
  } catch (error) {
    console.error("Falha ao servir página administrativa protegida:", error);
    return res.status(503).send("Área administrativa temporariamente indisponível.");
  }
}
