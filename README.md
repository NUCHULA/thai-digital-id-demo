# Thai Digital ID — Demo

Demo แสดง flow การ login ด้วย **DGA Digital ID** (OIDC) และ **ThaID** (QR + Biometric) — 2 ระบบยืนยันตัวตนดิจิทัลของไทย

## Live Demo (GitHub Pages)

**ไม่ต้องติดตั้งอะไร** — เปิด link ได้เลย:

> https://NUCHULA.github.io/thai-digital-id-demo/

- DGA Digital ID: เลือก mock user → ดู profile + JWT token
- ThaID: กด Login → เห็น QR → กด Approve → ดู profile

## Run locally (Full Server)

```bash
bun install
bun run dev     # http://localhost:3456
```

Features เพิ่มจาก static demo:
- Mock OIDC Provider จริง (ออก JWT, verify signature)
- ThaID polling endpoint จริง (request → poll → approve)
- พร้อมสลับ `OIDC_MODE=real` เมื่อได้ credentials จาก DGA

## ระบบที่ demo

| | DGA Digital ID | ThaID |
|---|---|---|
| **หน่วยงาน** | สพร. (DGA) | กรมการปกครอง (DOPA) |
| **Flow** | OIDC redirect (web) | QR scan + biometric (mobile app) |
| **Protocol** | OpenID Connect | REST API + Polling |

## Files

| File | Description |
|------|-------------|
| `docs/index.html` | Static demo (GitHub Pages) |
| `server.ts` | Full Bun + Hono server (DGA mock OIDC + ThaID mock) |
| `public/index.html` | Server-mode frontend |
| `production-integration-guide.md` | Production integration guide |
| `research-thai-digital-id.md` | Research & comparison |

## Deploy (Render)

[![Deploy to Render](https://render.com/images/deploy-to-render-button.svg)](https://render.com/deploy)

```bash
# Or manually:
OIDC_MODE=mock bun run start
```

## License

MIT
