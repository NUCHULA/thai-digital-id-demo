# Thai Digital ID & DGA ID — Research & Integration Guide

**Date**: 2026-03-11
**Status**: Research Complete
**Author**: NJ (Oracle)

---

## 1. Overview: 2 ระบบหลัก

| Feature | DGA Digital ID | ThaID (Thai Digital ID) |
|---------|---------------|------------------------|
| **หน่วยงาน** | สพร. (DGA) | กรมการปกครอง (DOPA) |
| **Protocol** | OpenID Connect (OIDC) | REST API + QR Code + Polling |
| **Architecture** | Centralized (DGA server) | Mobile app-based (ThaID app) |
| **Complexity** | Low-Medium | Medium |
| **Target** | Government e-Services | ยืนยันตัวตนระดับสูง |
| **UX** | Browser redirect | QR scan / Deep link |
| **Biometric** | ขึ้นกับ IAL level | สแกนใบหน้า/ลายนิ้วมือในแอป |
| **ต้องติดตั้งแอป** | ไม่ | ใช่ (ThaID app) |
| **Use Case** | Login ระบบราชการ | ยืนยันตัวตน + biometric |
| **Demo Feasibility** | Yes (standard OIDC) | Yes (QR + polling mock) |

---

## 2. DGA Digital ID (แนะนำเริ่มจากระบบนี้)

### 2.1 Architecture (NIST 800-63-3)

```
┌──────────┐     ┌─────────────────────┐     ┌──────────────┐
│  Entity  │────▶│  ID Provider (IDP)  │────▶│  Authorizing │
│ (ผู้ใช้)  │     │  DGA Digital ID     │     │  Source (AS) │
└──────────┘     └─────────────────────┘     └──────────────┘
                          │
                          ▼
                 ┌──────────────────┐
                 │ Relying Party    │
                 │ (Your App = RP)  │
                 └──────────────────┘
```

### 2.2 OpenID Connect Flow

```
User → Your App → DGA Authorization Server → User Login → Callback → Token → UserInfo
```

**Standard OIDC Authorization Code Flow:**
1. User clicks "Login with Digital ID"
2. Redirect to `https://accounts.egov.go.th/authorize`
3. User authenticates on DGA
4. DGA redirects back with `authorization_code`
5. Your server exchanges code for `access_token` + `id_token`
6. Fetch user info from `/userinfo` endpoint

### 2.3 Endpoints (Estimated based on OIDC standard)

| Endpoint | URL (Version 2) |
|----------|-----------------|
| **Issuer** | `https://accounts.egov.go.th` |
| **Well-Known** | `https://accounts.egov.go.th/.well-known/openid-configuration` |
| **Authorization** | `https://accounts.egov.go.th/oauth/authorize` |
| **Token** | `https://accounts.egov.go.th/oauth/token` |
| **UserInfo** | `https://accounts.egov.go.th/oauth/userinfo` |
| **Connect Portal** | `https://connect.egov.go.th` |

> **Note**: Exact endpoints ต้องยืนยันจาก DGA Admin Manual หรือ `.well-known/openid-configuration`

### 2.4 สิ่งที่ต้องการเพื่อเชื่อมต่อ (Required Credentials)

| Item | Description | วิธีได้มา |
|------|-------------|----------|
| **client_id** | Application identifier | สมัครผ่าน DGA |
| **client_secret** | Application secret | สมัครผ่าน DGA |
| **redirect_uri** | Callback URL ของ app | กำหนดเอง |
| **scopes** | `openid profile email` (อย่างน้อย) | ตาม OIDC standard |
| **RP Registration** | ลงทะเบียนเป็น Relying Party | ติดต่อ DGA |

### 2.5 ขั้นตอนสมัครเป็น Relying Party (RP)

1. **ติดต่อ DGA**: contact@dga.or.th หรือ 02-612-6060
2. **ส่งเอกสาร**: หนังสือขอเชื่อมต่อจากหน่วยงาน
3. **ระบุ redirect_uri**: ที่อยู่ callback ของระบบ
4. **รับ client_id + client_secret**: จาก DGA
5. **ทดสอบ Sandbox**: (ถ้ามี) หรือ Production

### 2.6 Assurance Levels

**Identity Assurance Level (IAL):**
| Level | Description |
|-------|-------------|
| IAL1 | Self-asserted (แจ้งเอง) |
| IAL2 | Basic verification (สำเนาบัตร) |
| IAL3 | Strict + biometrics (สแกนใบหน้า/ลายนิ้วมือ) |

**Authentication Assurance Level (AAL):**
| Level | Description |
|-------|-------------|
| AAL1 | Single-factor (username/password) |
| AAL2 | Two-factor (PIN + OTP) |
| AAL3 | Hardware-based (crypto key) |

### 2.7 DGA Source Code (Official)

| Language | Repository |
|----------|-----------|
| JavaScript | [digitalId-relying-party-js](https://github.com/DGA-Thailand/digitalId-relying-party-js) |
| PHP | [relying-party-php](https://sc.dga.or.th/openid-connect/relying-party-php) |
| .NET/C# | [digitalId-relying-party-net](https://github.com/DGA-Thailand/digitalId-relying-party-net) |

---

## 3. ThaID (Thai Digital ID) — กรมการปกครอง (DOPA)

### 3.1 ThaID คืออะไร

ThaID เป็นแอปมือถือของ **กรมการปกครอง (DOPA)** ที่ให้บริการยืนยันตัวตนดิจิทัล:

- **ระบุตัวตนด้วย QR Code** — เว็บแสดง QR, ผู้ใช้สแกนด้วยแอป ThaID
- **Deep Link** — เปิดแอป ThaID โดยตรงจากมือถือ (thaid:// scheme)
- **Biometric Verification** — สแกนใบหน้า / ลายนิ้วมือในแอป

### 3.2 Architecture

```
┌──────────┐                    ┌──────────────┐
│  ผู้ใช้   │──── สแกน QR ────▶│  ThaID App   │
│  (Web)   │                   │  (มือถือ)     │
└────┬─────┘                   └──────┬───────┘
     │                                │
     │    ┌────────────────────┐      │
     └───▶│  Your App (RP)    │      │
          │  แสดง QR + Poll   │      │
          └────────┬──────────┘      │
                   │                  │
                   ▼                  ▼
          ┌──────────────────────────────┐
          │       ThaID Server          │
          │       (DOPA)                │
          │  - Request management       │
          │  - Identity verification    │
          │  - User data storage        │
          └──────────────────────────────┘
```

### 3.3 QR Authentication Flow

1. **RP สร้าง request** → POST to ThaID API → ได้ request_id + QR data
2. **แสดง QR บนเว็บ** → ผู้ใช้เห็น QR code
3. **ผู้ใช้สแกน QR** → เปิดแอป ThaID บนมือถือ
4. **แอปแสดง consent** → รายละเอียดว่าใครขอข้อมูลอะไร
5. **ผู้ใช้ยืนยัน** → สแกนใบหน้า/ลายนิ้วมือ
6. **แอปส่ง approval** → ไปที่ ThaID Server
7. **RP poll สถานะ** → GET status → ได้ approved
8. **RP ดึง user data** → ชื่อ, PID, วันเกิด, รูปถ่าย

### 3.4 Deep Link Pattern (Mobile Web)

เมื่อ user เปิดเว็บบนมือถืออยู่แล้ว ไม่ต้องสแกน QR — ใช้ deep link เปิดแอปโดยตรง:

```
thaid://auth?request_id=xxx&callback=https://your-app.com/auth/thaid/callback
```

Flow:
1. กด "Login with ThaID" บนมือถือ
2. เปิดแอป ThaID ผ่าน deep link
3. ยืนยันตัวตน + biometric
4. Redirect กลับเว็บผ่าน callback URL

### 3.5 Data ที่ได้จาก ThaID

| Field | Description |
|-------|-------------|
| **pid** | เลขบัตรประชาชน 13 หลัก |
| **name_th** | ชื่อ-นามสกุล (ภาษาไทย) |
| **name_en** | ชื่อ-นามสกุล (English) |
| **birthdate** | วันเกิด |
| **address** | ที่อยู่ตามทะเบียนบ้าน |
| **photo** | รูปถ่ายจากบัตรประชาชน |
| **gender** | เพศ |
| **issue_date** | วันออกบัตร |
| **expiry_date** | วันหมดอายุบัตร |

### 3.6 ThaID vs DGA: เลือกอันไหน?

| Scenario | Recommended |
|----------|------------|
| Web app login สำหรับประชาชน | **DGA Digital ID** (OIDC, ง่ายกว่า) |
| Government service portal | **DGA Digital ID** |
| ยืนยันตัวตนระดับสูง (biometric) | **ThaID** |
| Mobile-first application | **ThaID** (deep link) |
| ต้องการรูปถ่ายจากบัตร | **ThaID** |
| Prototype/Demo | **DGA** (OIDC standard) |
| ทั้งสองอย่าง | เริ่มจาก **DGA** แล้วเพิ่ม **ThaID** |

---

## 4. Action Items

- [ ] ติดต่อ DGA ขอ client_id/client_secret (contact@dga.or.th / 02-612-6060)
- [ ] ตรวจสอบ `.well-known/openid-configuration` endpoint
- [ ] ทดสอบ demo login ด้วย mock OIDC flow (DGA)
- [ ] ทดสอบ demo ThaID flow ด้วย mock QR + polling
- [ ] ศึกษา DGA Admin Manual (PDF ถ้าดาวน์โหลดได้)
- [ ] ศึกษา ThaID API Documentation จาก DOPA
- [ ] พิจารณา integrate ทั้ง 2 ระบบ (DGA + ThaID)

---

## Sources

- [DGA Digital ID Official](https://www.dga.or.th/en/our-services/digital-platform-services/digitalid/)
- [DGA Connect Portal](https://connect.egov.go.th/Home/Index)
- [DGA GitHub](https://github.com/DGA-Thailand)
- [DGA Knowledge Base](https://kb.dga.or.th/digital-id/1about/)
- [DGA Admin Manual (PDF)](https://accounts.egov.go.th/Download/OpenID_SSO_AdminManual_1.0_17042019.pdf)
- [ThaID Official](https://thaid.bora.dopa.go.th/) — กรมการปกครอง
- [DOPA](https://www.bora.dopa.go.th/) — สำนักบริหารการทะเบียน
