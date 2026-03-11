/**
 * Thai Digital ID (DGA) — Demo Login Server
 *
 * 3 roles in 1 server:
 *   A. Mock OIDC Provider (จำลอง DGA accounts.egov.go.th)
 *   B. Relying Party (RP) — your app's auth endpoints
 *   C. Static file server for the login UI
 *
 * Toggle OIDC_MODE=mock|real to switch between mock and DGA production.
 */

import { Hono } from "hono";
import { cors } from "hono/cors";
import { serveStatic } from "hono/bun";
import * as jose from "jose";
import crypto from "crypto";

// ─── Config ──────────────────────────────────────────────

const PORT = Number(process.env.PORT) || 3456;
const OIDC_MODE = (process.env.OIDC_MODE || "mock") as "mock" | "real";

// Auto-detect BASE_URL: Render provides RENDER_EXTERNAL_URL
const BASE_URL =
  process.env.BASE_URL ||
  process.env.RENDER_EXTERNAL_URL ||
  `http://localhost:${PORT}`;

// Real DGA endpoints (estimated from OIDC standard)
const DGA_REAL = {
  issuer: "https://accounts.egov.go.th",
  authorization_endpoint: "https://accounts.egov.go.th/authorize",
  token_endpoint: "https://accounts.egov.go.th/token",
  userinfo_endpoint: "https://accounts.egov.go.th/userinfo",
  jwks_uri: "https://accounts.egov.go.th/.well-known/jwks.json",
};

// Mock endpoints (local)
const DGA_MOCK = {
  issuer: `${BASE_URL}/mock-oidc`,
  authorization_endpoint: `${BASE_URL}/mock-oidc/authorize`,
  token_endpoint: `${BASE_URL}/mock-oidc/token`,
  userinfo_endpoint: `${BASE_URL}/mock-oidc/userinfo`,
  jwks_uri: `${BASE_URL}/mock-oidc/.well-known/jwks.json`,
};

// RP credentials (in production, store securely)
const CLIENT_ID = process.env.CLIENT_ID || "demo-rp-client";
const CLIENT_SECRET = process.env.CLIENT_SECRET || "demo-rp-secret";
const REDIRECT_URI = `${BASE_URL}/auth/callback`;

function getOIDCConfig() {
  return OIDC_MODE === "real" ? DGA_REAL : DGA_MOCK;
}

// ─── In-memory stores ────────────────────────────────────

// Session store: sessionId -> { accessToken, idToken, userInfo }
const sessions = new Map<string, {
  accessToken: string;
  idToken: string;
  userInfo: Record<string, unknown>;
}>();

// Auth code store (mock): code -> { clientId, redirectUri, userId }
const authCodes = new Map<string, {
  clientId: string;
  redirectUri: string;
  userId: string;
  expiresAt: number;
}>();

// State store (CSRF): state -> { createdAt }
const pendingStates = new Map<string, { createdAt: number }>();

// ThaID request store: requestId -> { status, userId, createdAt }
const thaidRequests = new Map<string, {
  status: "pending" | "approved" | "expired";
  userId: string | null;
  createdAt: number;
  sessionId: string | null;
}>();

// Mock ThaID user database
const MOCK_THAID_USERS: Record<string, {
  sub: string;
  name_th: string;
  name_en: string;
  pid: string;
  birthdate: string;
  address: string;
  gender: string;
}> = {
  default: {
    sub: "thaid-user-001",
    name_th: "สมชาย ใจดี",
    name_en: "Somchai Jaidee",
    pid: "1-XXXX-XXXXX-XX-1",
    birthdate: "1990-05-15",
    address: "กรุงเทพมหานคร",
    gender: "male",
  },
};

// ─── Mock OIDC: RSA Keys ────────────────────────────────

let mockPrivateKey: CryptoKey;
let mockPublicKey: CryptoKey;
let mockJWK: jose.JWK;
const MOCK_KID = "mock-dga-key-1";

async function initMockKeys() {
  const { privateKey, publicKey } = await jose.generateKeyPair("RS256");
  mockPrivateKey = privateKey;
  mockPublicKey = publicKey;
  mockJWK = await jose.exportJWK(publicKey);
  mockJWK.kid = MOCK_KID;
  mockJWK.use = "sig";
  mockJWK.alg = "RS256";
}

// Mock user database
const MOCK_USERS: Record<string, {
  sub: string;
  name: string;
  name_th: string;
  given_name: string;
  family_name: string;
  pid: string; // เลขบัตรประชาชน (masked)
  email: string;
  phone_number: string;
  ial: string; // Identity Assurance Level
}> = {
  demo: {
    sub: "dga-user-001",
    name: "Somchai Jaidee",
    name_th: "สมชาย ใจดี",
    given_name: "Somchai",
    family_name: "Jaidee",
    pid: "1-XXXX-XXXXX-XX-1",
    email: "somchai@example.go.th",
    phone_number: "+66812345678",
    ial: "2.3",
  },
  admin: {
    sub: "dga-user-002",
    name: "Somying Rakdee",
    name_th: "สมหญิง รักดี",
    given_name: "Somying",
    family_name: "Rakdee",
    pid: "1-XXXX-XXXXX-XX-2",
    email: "somying@example.go.th",
    phone_number: "+66898765432",
    ial: "3",
  },
};

// ─── Hono App ────────────────────────────────────────────

const app = new Hono();
app.use("*", cors());

// ─── A. Mock OIDC Provider ──────────────────────────────

// Discovery
app.get("/mock-oidc/.well-known/openid-configuration", (c) => {
  return c.json({
    issuer: DGA_MOCK.issuer,
    authorization_endpoint: DGA_MOCK.authorization_endpoint,
    token_endpoint: DGA_MOCK.token_endpoint,
    userinfo_endpoint: DGA_MOCK.userinfo_endpoint,
    jwks_uri: DGA_MOCK.jwks_uri,
    response_types_supported: ["code"],
    subject_types_supported: ["public"],
    id_token_signing_alg_values_supported: ["RS256"],
    scopes_supported: ["openid", "profile", "email", "pid"],
    token_endpoint_auth_methods_supported: ["client_secret_post", "client_secret_basic"],
    claims_supported: ["sub", "name", "email", "pid", "ial", "phone_number"],
  });
});

// JWKS
app.get("/mock-oidc/.well-known/jwks.json", (c) => {
  return c.json({ keys: [mockJWK] });
});

// Authorization — render mock login form
app.get("/mock-oidc/authorize", (c) => {
  const clientId = c.req.query("client_id");
  const redirectUri = c.req.query("redirect_uri");
  const state = c.req.query("state");
  const scope = c.req.query("scope") || "openid profile";

  return c.html(`<!DOCTYPE html>
<html lang="th">
<head>
  <meta charset="UTF-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <title>DGA Digital ID — Mock Login</title>
  <style>
    * { margin: 0; padding: 0; box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif;
      background: linear-gradient(135deg, #1a365d 0%, #2d3748 100%);
      min-height: 100vh; display: flex; align-items: center; justify-content: center;
    }
    .card {
      background: white; border-radius: 16px; padding: 2.5rem;
      width: 400px; box-shadow: 0 20px 60px rgba(0,0,0,0.3);
    }
    .logo { text-align: center; margin-bottom: 1.5rem; }
    .logo h2 { color: #1a56db; font-size: 1.3rem; }
    .logo .mock-badge {
      display: inline-block; background: #fef3c7; color: #92400e;
      padding: 2px 10px; border-radius: 99px; font-size: 0.75rem; margin-top: 4px;
    }
    .info {
      background: #f1f5f9; padding: 0.8rem; border-radius: 8px;
      margin-bottom: 1.5rem; font-size: 0.85rem; color: #475569;
    }
    .info code { background: #e2e8f0; padding: 1px 4px; border-radius: 3px; font-size: 0.8rem; }
    label { display: block; font-weight: 500; margin-bottom: 0.3rem; color: #334155; font-size: 0.9rem; }
    select, input {
      width: 100%; padding: 0.7rem; border: 1px solid #cbd5e1;
      border-radius: 8px; font-size: 0.95rem; margin-bottom: 1rem;
    }
    button {
      width: 100%; padding: 0.8rem; background: #1a56db; color: white;
      border: none; border-radius: 8px; font-size: 1rem; cursor: pointer;
      font-weight: 600; transition: background 0.2s;
    }
    button:hover { background: #1e40af; }
    .scope { color: #64748b; font-size: 0.8rem; margin-bottom: 1rem; }
  </style>
</head>
<body>
  <div class="card">
    <div class="logo">
      <h2>DGA Digital ID</h2>
      <span class="mock-badge">Mock Provider</span>
    </div>
    <div class="info">
      <strong>Client:</strong> <code>${clientId}</code><br>
      <strong>Redirect:</strong> <code>${redirectUri}</code>
    </div>
    <form method="POST" action="/mock-oidc/authorize">
      <input type="hidden" name="client_id" value="${clientId}">
      <input type="hidden" name="redirect_uri" value="${redirectUri}">
      <input type="hidden" name="state" value="${state || ""}">
      <input type="hidden" name="scope" value="${scope}">

      <label>Select Mock User</label>
      <select name="user_id">
        <option value="demo">สมชาย ใจดี (IAL 2.3)</option>
        <option value="admin">สมหญิง รักดี (IAL 3)</option>
      </select>

      <div class="scope">Scopes requested: <code>${scope}</code></div>

      <button type="submit">Authorize</button>
    </form>
  </div>
</body>
</html>`);
});

// Authorization — process login, issue code
app.post("/mock-oidc/authorize", async (c) => {
  const body = await c.req.parseBody();
  const clientId = body.client_id as string;
  const redirectUri = body.redirect_uri as string;
  const state = body.state as string;
  const userId = body.user_id as string;

  // Generate authorization code
  const code = crypto.randomBytes(32).toString("hex");
  authCodes.set(code, {
    clientId,
    redirectUri,
    userId,
    expiresAt: Date.now() + 5 * 60 * 1000, // 5 min
  });

  const url = new URL(redirectUri);
  url.searchParams.set("code", code);
  if (state) url.searchParams.set("state", state);

  return c.redirect(url.toString());
});

// Token exchange
app.post("/mock-oidc/token", async (c) => {
  const body = await c.req.parseBody();
  const code = body.code as string;
  const grantType = body.grant_type as string;
  const clientId = body.client_id as string;
  const clientSecret = body.client_secret as string;

  if (grantType !== "authorization_code") {
    return c.json({ error: "unsupported_grant_type" }, 400);
  }

  const authCode = authCodes.get(code);
  if (!authCode || authCode.expiresAt < Date.now()) {
    authCodes.delete(code);
    return c.json({ error: "invalid_grant", error_description: "Code expired or invalid" }, 400);
  }

  if (authCode.clientId !== clientId) {
    return c.json({ error: "invalid_client" }, 401);
  }

  // Consume the code (one-time use)
  authCodes.delete(code);

  const user = MOCK_USERS[authCode.userId];
  if (!user) {
    return c.json({ error: "server_error", error_description: "User not found" }, 500);
  }

  // Sign ID token
  const idToken = await new jose.SignJWT({
    sub: user.sub,
    name: user.name,
    email: user.email,
    pid: user.pid,
    ial: user.ial,
    nonce: body.nonce as string || undefined,
  })
    .setProtectedHeader({ alg: "RS256", kid: MOCK_KID })
    .setIssuer(DGA_MOCK.issuer)
    .setAudience(clientId)
    .setIssuedAt()
    .setExpirationTime("1h")
    .sign(mockPrivateKey);

  // Generate access token (opaque — maps to user)
  const accessToken = crypto.randomBytes(32).toString("hex");
  // Store for userinfo lookup
  sessions.set(`mock-at-${accessToken}`, {
    accessToken,
    idToken,
    userInfo: user as unknown as Record<string, unknown>,
  });

  return c.json({
    access_token: accessToken,
    token_type: "Bearer",
    expires_in: 3600,
    id_token: idToken,
    scope: "openid profile email pid",
  });
});

// UserInfo
app.get("/mock-oidc/userinfo", (c) => {
  const auth = c.req.header("Authorization");
  if (!auth?.startsWith("Bearer ")) {
    return c.json({ error: "invalid_token" }, 401);
  }
  const token = auth.slice(7);
  const session = sessions.get(`mock-at-${token}`);
  if (!session) {
    return c.json({ error: "invalid_token", error_description: "Token not found" }, 401);
  }
  return c.json(session.userInfo);
});

// ─── B. Relying Party (RP) ──────────────────────────────

// Start login — redirect to OIDC authorize
app.get("/auth/login", (c) => {
  const oidc = getOIDCConfig();
  const state = crypto.randomBytes(16).toString("hex");
  pendingStates.set(state, { createdAt: Date.now() });

  const url = new URL(oidc.authorization_endpoint);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("client_id", CLIENT_ID);
  url.searchParams.set("redirect_uri", REDIRECT_URI);
  url.searchParams.set("scope", "openid profile email pid");
  url.searchParams.set("state", state);

  return c.redirect(url.toString());
});

// Callback — exchange code for tokens
app.get("/auth/callback", async (c) => {
  const code = c.req.query("code");
  const state = c.req.query("state");
  const error = c.req.query("error");

  if (error) {
    return c.json({ error, error_description: c.req.query("error_description") }, 400);
  }

  // Verify state (CSRF protection)
  if (!state || !pendingStates.has(state)) {
    return c.json({ error: "invalid_state", message: "CSRF state mismatch" }, 400);
  }
  pendingStates.delete(state);

  if (!code) {
    return c.json({ error: "missing_code" }, 400);
  }

  const oidc = getOIDCConfig();

  // Exchange code for tokens
  const tokenRes = await fetch(oidc.token_endpoint, {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "authorization_code",
      code,
      redirect_uri: REDIRECT_URI,
      client_id: CLIENT_ID,
      client_secret: CLIENT_SECRET,
    }),
  });

  if (!tokenRes.ok) {
    const err = await tokenRes.json();
    return c.json({ error: "token_exchange_failed", details: err }, 500);
  }

  const tokenData = await tokenRes.json() as {
    access_token: string;
    id_token: string;
    token_type: string;
    expires_in: number;
  };

  // Verify ID token
  let claims: jose.JWTPayload;
  try {
    if (OIDC_MODE === "mock") {
      // Verify against local key
      const result = await jose.jwtVerify(tokenData.id_token, mockPublicKey, {
        issuer: oidc.issuer,
        audience: CLIENT_ID,
      });
      claims = result.payload;
    } else {
      // Verify against remote JWKS
      const JWKS = jose.createRemoteJWKSet(new URL(oidc.jwks_uri));
      const result = await jose.jwtVerify(tokenData.id_token, JWKS, {
        issuer: oidc.issuer,
        audience: CLIENT_ID,
      });
      claims = result.payload;
    }
  } catch (err) {
    return c.json({
      error: "id_token_verification_failed",
      message: err instanceof Error ? err.message : String(err),
    }, 401);
  }

  // Fetch userinfo
  const userInfoRes = await fetch(oidc.userinfo_endpoint, {
    headers: { Authorization: `Bearer ${tokenData.access_token}` },
  });
  const userInfo = await userInfoRes.json() as Record<string, unknown>;

  // Create session
  const sessionId = crypto.randomBytes(16).toString("hex");
  sessions.set(sessionId, {
    accessToken: tokenData.access_token,
    idToken: tokenData.id_token,
    userInfo,
  });

  // Redirect to frontend with session cookie
  // For demo, we pass sessionId as query param (use httpOnly cookie in production)
  return c.redirect(`/?session=${sessionId}`);
});

// Get session info (called by frontend)
app.get("/auth/session", (c) => {
  const sessionId = c.req.query("id");
  if (!sessionId) {
    return c.json({ authenticated: false });
  }

  const session = sessions.get(sessionId);
  if (!session) {
    return c.json({ authenticated: false });
  }

  // Decode ID token claims for display
  const idTokenClaims = jose.decodeJwt(session.idToken);

  return c.json({
    authenticated: true,
    userInfo: session.userInfo,
    idToken: {
      raw: session.idToken,
      claims: idTokenClaims,
    },
    mode: OIDC_MODE,
  });
});

// Logout
app.get("/auth/logout", (c) => {
  const sessionId = c.req.query("session");
  if (sessionId) {
    sessions.delete(sessionId);
  }
  return c.redirect("/");
});

// ─── C. Mock ThaID Provider ─────────────────────────────

// Generate QR data (mock ThaID server)
app.get("/mock-thaid/qr", (c) => {
  const requestId = crypto.randomBytes(16).toString("hex");
  thaidRequests.set(requestId, {
    status: "pending",
    userId: null,
    createdAt: Date.now(),
    sessionId: null,
  });

  // Auto-expire after 5 minutes
  setTimeout(() => {
    const req = thaidRequests.get(requestId);
    if (req && req.status === "pending") {
      req.status = "expired";
    }
  }, 5 * 60 * 1000);

  return c.json({
    request_id: requestId,
    qr_data: `${BASE_URL}/mock-thaid/approve/${requestId}`,
    deep_link: `thaid://auth?request_id=${requestId}&callback=${encodeURIComponent(BASE_URL + "/auth/thaid/callback")}`,
    expires_in: 300,
  });
});

// Check request status (mock ThaID server)
app.get("/mock-thaid/status/:requestId", (c) => {
  const requestId = c.req.param("requestId");
  const request = thaidRequests.get(requestId);

  if (!request) {
    return c.json({ error: "request_not_found" }, 404);
  }

  return c.json({
    request_id: requestId,
    status: request.status,
    session_id: request.sessionId,
  });
});

// Approve request (simulates user tapping approve in ThaID app)
app.post("/mock-thaid/approve/:requestId", (c) => {
  const requestId = c.req.param("requestId");
  const request = thaidRequests.get(requestId);

  if (!request) {
    return c.json({ error: "request_not_found" }, 404);
  }

  if (request.status !== "pending") {
    return c.json({ error: "request_not_pending", status: request.status }, 400);
  }

  // Mark as approved and create session
  const user = MOCK_THAID_USERS.default;
  const sessionId = crypto.randomBytes(16).toString("hex");

  sessions.set(sessionId, {
    accessToken: `thaid-at-${crypto.randomBytes(16).toString("hex")}`,
    idToken: "",
    userInfo: user as unknown as Record<string, unknown>,
  });

  request.status = "approved";
  request.userId = user.sub;
  request.sessionId = sessionId;

  return c.json({
    status: "approved",
    message: "Identity verified via ThaID",
  });
});

// ─── D. ThaID RP Endpoints ──────────────────────────────

// Start ThaID login — create request and get QR
app.get("/auth/thaid", (c) => {
  const requestId = crypto.randomBytes(16).toString("hex");
  thaidRequests.set(requestId, {
    status: "pending",
    userId: null,
    createdAt: Date.now(),
    sessionId: null,
  });

  // Auto-expire after 5 minutes
  setTimeout(() => {
    const req = thaidRequests.get(requestId);
    if (req && req.status === "pending") {
      req.status = "expired";
    }
  }, 5 * 60 * 1000);

  return c.json({
    request_id: requestId,
    qr_data: `${BASE_URL}/mock-thaid/approve/${requestId}`,
    deep_link: `thaid://auth?request_id=${requestId}&callback=${encodeURIComponent(BASE_URL + "/auth/thaid/callback")}`,
    expires_in: 300,
  });
});

// Poll ThaID status
app.get("/auth/thaid/poll/:requestId", (c) => {
  const requestId = c.req.param("requestId");
  const request = thaidRequests.get(requestId);

  if (!request) {
    return c.json({ error: "request_not_found" }, 404);
  }

  return c.json({
    request_id: requestId,
    status: request.status,
    session_id: request.sessionId,
  });
});

// ─── E. Static Files ────────────────────────────────────

app.use("/*", serveStatic({ root: "./public" }));

// ─── Start ──────────────────────────────────────────────

await initMockKeys();

export default {
  port: PORT,
  fetch: app.fetch,
};

console.log(`
┌─────────────────────────────────────────────────────┐
│  Thai Digital ID — Demo Login Server                │
├─────────────────────────────────────────────────────┤
│  URL:   http://localhost:${PORT}                      │
│  Mode:  ${OIDC_MODE.padEnd(5)} ${OIDC_MODE === "mock" ? "(built-in mock OIDC)" : "(DGA production)   "}  │
│                                                     │
│  Providers:                                         │
│    DGA:   ${getOIDCConfig().issuer.substring(0, 41).padEnd(41)} │
│    ThaID: ${BASE_URL}/mock-thaid (mock)${" ".repeat(16)} │
│                                                     │
│  Set OIDC_MODE=real for DGA production              │
└─────────────────────────────────────────────────────┘
`);
