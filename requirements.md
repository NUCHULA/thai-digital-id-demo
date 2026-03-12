# Thai Digital ID — Requirements Checklist

## 1. DGA Digital ID (สพร.)

> Protocol: **OpenID Connect (OIDC)** — web-based redirect flow

### Credentials ที่ต้องมี

| Item | Description | Status |
|------|-------------|--------|
| `client_id` | รหัสระบุ application | ⬜ รอสมัคร |
| `client_secret` | Secret key สำหรับแลก token | ⬜ รอสมัคร |
| `redirect_uri` | Callback URL เช่น `https://app.go.th/auth/callback` | ⬜ กำหนด |
| `scopes` | `openid profile email pid` (อย่างน้อย) | ✅ ใช้ OIDC standard |

### เอกสารที่ต้องเตรียม

| Item | Status |
|------|--------|
| หนังสือขอเชื่อมต่อจากหน่วยงาน | ⬜ |
| ชื่อระบบ + รายละเอียดการใช้งาน | ⬜ |
| ชื่อผู้ประสานงาน + เบอร์ติดต่อ | ⬜ |
| URL ของระบบ production | ⬜ |

### Infrastructure ที่ต้องมี

| Item | Status |
|------|--------|
| HTTPS domain + certificate | ⬜ |
| Backend server (รองรับ OIDC redirect) | ✅ มี server.ts |
| Session / token storage | ✅ มีใน server |
| Error handling + logging | ⬜ |

### ช่องทางติดต่อ

- **Email:** contact@dga.or.th
- **โทร:** 02-612-6060
- **Portal:** https://connect.egov.go.th
- **Admin Manual:** https://accounts.egov.go.th/Download/OpenID_SSO_AdminManual_1.0_17042019.pdf

### ข้อมูลที่ได้กลับมา

| Field | Description |
|-------|-------------|
| `sub` | User ID (unique) |
| `name` / `name_th` | ชื่อ-นามสกุล (EN / TH) |
| `given_name` | ชื่อ |
| `family_name` | นามสกุล |
| `pid` | เลขบัตรประชาชน 13 หลัก |
| `email` | อีเมล |
| `phone_number` | เบอร์โทร |
| `ial` | Identity Assurance Level (1 / 2 / 3) |
| `aal` | Authentication Assurance Level (1 / 2 / 3) |
| `birthdate` | วันเกิด |
| `address` | ที่อยู่ |

---

## 2. ThaID — Thai Digital ID (กรมการปกครอง / DOPA)

> Protocol: **REST API + QR Code + Polling** — mobile app-based flow

### Credentials ที่ต้องมี

| Item | Description | Status |
|------|-------------|--------|
| `API Key` / `Client ID` | รหัสระบุ application | ⬜ รอสมัคร |
| `Secret Key` | สำหรับ sign request | ⬜ รอสมัคร |
| `callback_url` | URL รับผลหลัง approve | ⬜ กำหนด |

### เอกสารที่ต้องเตรียม

| Item | Status |
|------|--------|
| หนังสือขอเชื่อมต่อจากหน่วยงาน | ⬜ |
| ชื่อระบบ + วัตถุประสงค์การใช้งาน | ⬜ |
| ชื่อผู้ประสานงาน + เบอร์ติดต่อ | ⬜ |
| URL ของระบบ production | ⬜ |

### Infrastructure ที่ต้องมี

| Item | Status |
|------|--------|
| HTTPS domain + certificate | ⬜ |
| Backend server (QR generate + polling) | ✅ มี server.ts |
| QR code generation | ✅ มี mock |
| Polling / webhook endpoint | ✅ มี mock |
| Session management | ✅ มีใน server |
| Deep link handling (mobile) | ⬜ |

### ช่องทางติดต่อ

- **หน่วยงาน:** สำนักบริหารการทะเบียน กรมการปกครอง
- **Web:** https://thaid.bora.dopa.go.th
- **DOPA:** https://www.bora.dopa.go.th

### ข้อมูลที่ได้กลับมา

| Field | Description |
|-------|-------------|
| `pid` | เลขบัตรประชาชน 13 หลัก |
| `name_th` | ชื่อ-นามสกุล (ภาษาไทย) |
| `name_en` | ชื่อ-นามสกุล (English) |
| `birthdate` | วันเกิด |
| `address` | ที่อยู่ตามทะเบียนบ้าน |
| `gender` | เพศ |
| `photo` | รูปถ่ายจากบัตรประชาชน |
| `issue_date` | วันออกบัตร |
| `expiry_date` | วันหมดอายุบัตร |

---

## เปรียบเทียบ

| | DGA Digital ID | ThaID |
|---|---|---|
| **หน่วยงาน** | สพร. (DGA) | กรมการปกครอง (DOPA) |
| **Credentials** | client_id + secret | API key + secret |
| **เอกสาร** | หนังสือ 1 ฉบับ | หนังสือ 1 ฉบับ |
| **Server** | HTTPS ธรรมดา | HTTPS + QR + polling |
| **User ต้องติดตั้งแอป** | ไม่ | ต้องมีแอป ThaID |
| **ข้อมูลพิเศษ** | IAL/AAL level | รูปถ่าย, ที่อยู่ทะเบียนบ้าน |
| **ระยะเวลาได้ credentials** | ~1-2 สัปดาห์ | ~2-4 สัปดาห์ |
| **เหมาะกับ** | Web login ทั่วไป | ยืนยันตัวตนระดับสูง + biometric |
| **Code complexity** | ~200 lines (OIDC standard) | ~300 lines (QR + polling) |
| **Demo** | ✅ ทำ mock ได้ | ✅ ทำ mock ได้ |
