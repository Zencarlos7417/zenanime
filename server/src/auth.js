import crypto from "node:crypto";
import fs from "node:fs";
import path from "node:path";
import express from "express";
import { dataDir } from "./paths.js";

const COOKIE_NAME = "zen_session";
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const RATE_WINDOW_MS = 10 * 60 * 1000;
const MAX_ATTEMPTS = 8;

export const serverHost =
  process.env.HOST || (process.env.RENDER ? "0.0.0.0" : "127.0.0.1");
const isLoopback = ["127.0.0.1", "::1", "localhost"].includes(serverHost);
const adminPassword = process.env.ZEN_ADMIN_PASSWORD || "";

export const authRequired = Boolean(adminPassword) || !isLoopback;
export const authConfigured = Boolean(adminPassword);

function loadSecret() {
  if (process.env.ZEN_SESSION_SECRET) return process.env.ZEN_SESSION_SECRET;
  const file = path.join(dataDir, ".session-secret");
  try {
    const existing = fs.readFileSync(file, "utf8").trim();
    if (existing.length >= 32) return existing;
  } catch {
    // Generate and persist a secret when none exists yet.
  }
  const generated = crypto.randomBytes(32).toString("hex");
  fs.writeFileSync(file, generated, { mode: 0o600 });
  return generated;
}

const sessionSecret = loadSecret();
const passwordTag = adminPassword
  ? crypto
      .createHmac("sha256", sessionSecret)
      .update(adminPassword)
      .digest("hex")
      .slice(0, 16)
  : "";

function digest(value) {
  return crypto.createHash("sha256").update(String(value), "utf8").digest();
}

function sameText(a, b) {
  return crypto.timingSafeEqual(digest(a), digest(b));
}

function signToken() {
  const payload = Buffer.from(
    JSON.stringify({ exp: Date.now() + SESSION_TTL_MS, v: passwordTag }),
    "utf8",
  ).toString("base64url");
  const sig = crypto
    .createHmac("sha256", sessionSecret)
    .update(payload)
    .digest("base64url");
  return `${payload}.${sig}`;
}

function verifyToken(token) {
  if (!token || !authConfigured) return false;
  const parts = token.split(".");
  if (parts.length !== 2) return false;
  const [payloadPart, sigPart] = parts;
  const expected = crypto
    .createHmac("sha256", sessionSecret)
    .update(payloadPart)
    .digest("base64url");
  const a = Buffer.from(sigPart);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) return false;
  try {
    const payload = JSON.parse(
      Buffer.from(payloadPart, "base64url").toString("utf8"),
    );
    return (
      typeof payload.exp === "number" &&
      payload.exp > Date.now() &&
      typeof payload.v === "string" &&
      sameText(payload.v, passwordTag)
    );
  } catch {
    return false;
  }
}

function readCookie(req, name) {
  const header = req.headers.cookie;
  if (!header) return "";
  for (const part of header.split(";")) {
    const idx = part.indexOf("=");
    if (idx === -1) continue;
    if (part.slice(0, idx).trim() !== name) continue;
    try {
      return decodeURIComponent(part.slice(idx + 1).trim());
    } catch {
      return "";
    }
  }
  return "";
}

export function isAuthenticated(req) {
  if (!authRequired) return true;
  if (!authConfigured) return false;
  return verifyToken(readCookie(req, COOKIE_NAME));
}

export function requireAdmin(req, res, next) {
  if (!authRequired) return next();
  if (!authConfigured)
    return res.status(403).json({
      error: "Configura ZEN_ADMIN_PASSWORD en el servidor para habilitar ZenStudio.",
    });
  if (!isAuthenticated(req))
    return res.status(401).json({
      error: "Inicia sesión en ZenStudio para continuar.",
    });
  next();
}

const attempts = new Map();

function checkRateLimit(ip) {
  const now = Date.now();
  if (attempts.size > 1000) {
    for (const [key, entry] of attempts) {
      if (entry.resetAt <= now) attempts.delete(key);
    }
  }
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) return false;
  return entry.count >= MAX_ATTEMPTS;
}

function recordFailure(ip) {
  const now = Date.now();
  const entry = attempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    attempts.set(ip, { count: 1, resetAt: now + RATE_WINDOW_MS });
  } else {
    entry.count += 1;
  }
}

export const authRouter = express.Router();
authRouter.use(express.json({ limit: "8kb" }));

authRouter.get("/session", (req, res) => {
  res.json({
    required: authRequired,
    configured: authConfigured,
    authenticated: isAuthenticated(req),
  });
});

authRouter.post("/login", (req, res) => {
  if (!authRequired) return res.json({ authenticated: true });
  if (!authConfigured)
    return res.status(403).json({
      error: "Configura ZEN_ADMIN_PASSWORD en el servidor para habilitar ZenStudio.",
    });
  const ip = req.ip || "unknown";
  if (checkRateLimit(ip))
    return res.status(429).json({
      error: "Demasiados intentos fallidos. Espera unos minutos.",
    });
  const password = typeof req.body?.password === "string" ? req.body.password : "";
  if (!password || !sameText(password, adminPassword)) {
    recordFailure(ip);
    return res.status(401).json({ error: "Contraseña incorrecta." });
  }
  attempts.delete(ip);
  const secure = req.secure || req.get("x-forwarded-proto") === "https";
  res.cookie(COOKIE_NAME, signToken(), {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
    maxAge: SESSION_TTL_MS,
  });
  res.json({ authenticated: true });
});

authRouter.post("/logout", (req, res) => {
  const secure = req.secure || req.get("x-forwarded-proto") === "https";
  res.clearCookie(COOKIE_NAME, {
    httpOnly: true,
    sameSite: "lax",
    secure,
    path: "/",
  });
  res.sendStatus(204);
});
