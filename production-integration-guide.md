# Thai Digital ID — Production Integration Guide

**Date**: 2026-03-11
**Purpose**: อธิบาย flow ทั้งหมดที่ต้องทำเพื่อใช้งานจริง ทั้ง DGA Digital ID และ ThaID

---

## 1. DGA Digital ID — Production Flow

### 1.1 ภาพรวม: จาก 0 สู่ Production

```mermaid
flowchart TD
    subgraph PREP["Phase 1: เตรียมตัว"]
        A1[📋 เตรียมเอกสารหน่วยงาน]
        A2[📧 ติดต่อ DGA<br/>contact@dga.or.th<br/>02-612-6060]
        A3[📝 ส่งหนังสือขอเชื่อมต่อ<br/>+ ระบุ redirect_uri]
        A1 --> A2 --> A3
    end

    subgraph CRED["Phase 2: รับ Credentials"]
        B1[🔑 ได้รับ client_id]
        B2[🔐 ได้รับ client_secret]
        B3[📄 ได้รับ DGA Admin Manual PDF]
        B4[🌐 เข้าถึง DGA Connect Portal<br/>connect.egov.go.th]
        A3 --> B1 & B2 & B3 & B4
    end

    subgraph DEV["Phase 3: พัฒนา"]
        C1[⚙️ อ่าน .well-known/openid-configuration]
        C2[💻 Implement OIDC Auth Code Flow]
        C3[🔒 ตั้งค่า HTTPS + redirect_uri]
        C4[🧪 ทดสอบกับ Sandbox/Staging]
        B1 & B2 --> C1 --> C2 --> C3 --> C4
    end

    subgraph PROD["Phase 4: Go Live"]
        D1[✅ DGA Review & Approve]
        D2[🚀 เปลี่ยน endpoint เป็น Production]
        D3[📊 Monitor & Log]
        C4 --> D1 --> D2 --> D3
    end

    style PREP fill:#dbeafe,stroke:#3b82f6
    style CRED fill:#fef3c7,stroke:#f59e0b
    style DEV fill:#dcfce7,stroke:#22c55e
    style PROD fill:#fce7f3,stroke:#ec4899
```

### 1.2 OIDC Authorization Code Flow (Technical)

```mermaid
sequenceDiagram
    actor User as ผู้ใช้ (Citizen)
    participant App as Your App (RP)
    participant DGA as DGA Digital ID<br/>accounts.egov.go.th

    Note over User,DGA: ข้อมูลที่ต้องมี: client_id, client_secret, redirect_uri

    User->>App: 1. กด "Login with Digital ID"
    App->>App: สร้าง state (CSRF token)
    App->>DGA: 2. Redirect → /oauth/authorize<br/>?response_type=code<br/>&client_id=xxx<br/>&redirect_uri=xxx<br/>&scope=openid profile email pid<br/>&state=random123

    Note over DGA: DGA จัดการ authentication<br/>(PIN, OTP, Biometric)

    DGA->>User: 3. แสดงหน้า Login + Consent
    User->>DGA: 4. ยืนยันตัวตน + ให้ consent
    DGA->>App: 5. Redirect → redirect_uri<br/>?code=AUTH_CODE&state=random123

    App->>App: 6. ตรวจ state ตรงกันไหม (CSRF)
    App->>DGA: 7. POST /oauth/token<br/>grant_type=authorization_code<br/>code=AUTH_CODE<br/>client_id + client_secret

    DGA->>App: 8. Response:<br/>access_token + id_token (JWT)

    App->>App: 9. Verify id_token<br/>- ตรวจ signature (RS256 + JWKS)<br/>- ตรวจ issuer, audience, exp

    App->>DGA: 10. GET /oauth/userinfo<br/>Authorization: Bearer access_token

    DGA->>App: 11. User Claims:<br/>sub, name, pid, email, ial, aal

    App->>User: 12. Login สำเร็จ ✅
```

### 1.3 ข้อมูลที่ต้องเตรียม (Checklist)

```mermaid
mindmap
    root((DGA Digital ID<br/>Production))
        📋 เอกสาร
            หนังสือขอเชื่อมต่อจากหน่วยงาน
            ชื่อระบบ + รายละเอียด
            ชื่อผู้ประสานงาน
            URL ของระบบ production
        🔑 Credentials จาก DGA
            client_id
            client_secret
            Allowed redirect_uri list
            Allowed scopes
        🖥️ ฝั่ง Server ของเรา
            HTTPS certificate
            Domain name จริง
            Backend server รองรับ OIDC
            Session/Token storage
            Error handling + logging
        🔒 Security
            HTTPS บังคับ
            state parameter ป้องกัน CSRF
            id_token verify ด้วย JWKS
            client_secret เก็บใน env/vault
            Token expiry handling
```

### 1.4 Data ที่ได้จาก DGA (User Claims)

```mermaid
erDiagram
    ID_TOKEN {
        string sub "User ID (unique)"
        string iss "Issuer (accounts.egov.go.th)"
        string aud "Audience (your client_id)"
        number iat "Issued at (timestamp)"
        number exp "Expiration (timestamp)"
        string nonce "Replay protection"
    }

    USERINFO {
        string sub "User ID (same as id_token)"
        string name "ชื่อ-นามสกุล (EN)"
        string name_th "ชื่อ-นามสกุล (TH)"
        string given_name "ชื่อ"
        string family_name "นามสกุล"
        string pid "เลขบัตรประชาชน 13 หลัก"
        string email "อีเมล"
        string phone_number "เบอร์โทร"
        string ial "Identity Assurance Level"
        string aal "Authentication Assurance Level"
        string birthdate "วันเกิด"
        string address "ที่อยู่"
    }

    ID_TOKEN ||--|| USERINFO : "sub matches"
```

---

## 2. ThaID (Thai Digital ID) — Production Flow

### 2.1 ภาพรวม: ThaID คืออะไร

ThaID เป็นแอปมือถือของ **กรมการปกครอง (DOPA)** สำหรับยืนยันตัวตนด้วย:
- **QR Code Scan** — เว็บแสดง QR, ผู้ใช้สแกนด้วยแอป ThaID
- **Deep Link** — เปิดแอป ThaID โดยตรงบนมือถือ
- **Biometric** — สแกนใบหน้า / ลายนิ้วมือในแอป ThaID

### 2.2 จาก 0 สู่ Production

```mermaid
flowchart TD
    subgraph PREP["Phase 1: เตรียมตัว"]
        A1[📋 ศึกษา ThaID API Documentation]
        A2[📧 ติดต่อ DOPA / สำนักทะเบียน]
        A3[📝 ลงทะเบียนเป็น RP<br/>+ ระบุ callback URL]
        A1 --> A2 --> A3
    end

    subgraph CRED["Phase 2: รับ Credentials"]
        B1[🔑 ได้รับ API Key / Client ID]
        B2[🔐 ได้รับ Secret Key]
        B3[📄 ได้รับ API Documentation]
        A3 --> B1 & B2 & B3
    end

    subgraph DEV["Phase 3: พัฒนา"]
        C1[💻 Implement QR Generation]
        C2[🔄 Implement Polling / Webhook]
        C3[🔒 ตั้งค่า HTTPS + Security]
        C4[🧪 ทดสอบกับ Sandbox]
        B1 & B2 --> C1 --> C2 --> C3 --> C4
    end

    subgraph PROD["Phase 4: Go Live"]
        D1[✅ DOPA Review & Approve]
        D2[🚀 เปลี่ยน endpoint เป็น Production]
        D3[📊 Monitor & Log]
        C4 --> D1 --> D2 --> D3
    end

    style PREP fill:#dbeafe,stroke:#3b82f6
    style CRED fill:#fef3c7,stroke:#f59e0b
    style DEV fill:#dcfce7,stroke:#22c55e
    style PROD fill:#fce7f3,stroke:#ec4899
```

### 2.3 ThaID QR Authentication Flow (Technical)

```mermaid
sequenceDiagram
    actor User as ผู้ใช้ (Citizen)
    participant Phone as ThaID App<br/>(มือถือ)
    participant App as Your App (RP)
    participant ThaID as ThaID Server<br/>(DOPA)

    User->>App: 1. กด "Login with ThaID"
    App->>ThaID: 2. POST /api/request<br/>สร้าง authentication request
    ThaID->>App: 3. Response:<br/>request_id + qr_data

    App->>User: 4. แสดง QR Code บนหน้าเว็บ

    Note over App: Frontend เริ่ม polling<br/>GET /api/status/{request_id}<br/>ทุก 2 วินาที

    User->>Phone: 5. เปิดแอป ThaID<br/>สแกน QR Code
    Phone->>Phone: 6. แสดงรายละเอียด request<br/>ขอ consent จาก user
    User->>Phone: 7. ยืนยัน + สแกนใบหน้า/ลายนิ้วมือ

    Phone->>ThaID: 8. ส่ง approval<br/>(signed + biometric verified)

    ThaID->>ThaID: 9. อัพเดทสถานะ request<br/>pending → approved

    Note over App: Polling ได้รับ status: approved

    App->>ThaID: 10. GET /api/userinfo/{request_id}<br/>ดึงข้อมูลผู้ใช้

    ThaID->>App: 11. User Data:<br/>pid, name, birthdate, photo

    App->>User: 12. Login สำเร็จ ✅
```

### 2.4 Deep Link Flow (Mobile Web)

```mermaid
sequenceDiagram
    actor User as ผู้ใช้<br/>(บนมือถือ)
    participant Web as Your Web App
    participant Phone as ThaID App
    participant ThaID as ThaID Server

    User->>Web: 1. กด "Login with ThaID" (บนมือถือ)
    Web->>ThaID: 2. สร้าง request
    ThaID->>Web: 3. request_id + deep_link_url

    Web->>Phone: 4. Open deep link<br/>thaid://auth?request_id=xxx
    Phone->>User: 5. แสดง consent + biometric
    User->>Phone: 6. ยืนยันตัวตน

    Phone->>ThaID: 7. ส่ง approval
    Phone->>Web: 8. Redirect กลับ app<br/>callback_url?request_id=xxx&status=approved

    Web->>ThaID: 9. ดึง user data
    ThaID->>Web: 10. User info
    Web->>User: 11. Login สำเร็จ ✅
```

### 2.5 ข้อมูลที่ต้องเตรียม

```mermaid
mindmap
    root((ThaID<br/>Production))
        📋 เอกสาร
            หนังสือขอเชื่อมต่อ
            ชื่อระบบ + รายละเอียด
            วัตถุประสงค์การใช้งาน
        🔑 Credentials จาก DOPA
            API Key / Client ID
            Secret Key
            Allowed callback URLs
        🖥️ ฝั่ง Server
            HTTPS certificate
            QR code generation
            Polling / Webhook endpoint
            Session management
        📱 Mobile Support
            Deep link handling
            App-to-web callback
            Timeout handling
```

---

## 3. เปรียบเทียบ: DGA Digital ID vs ThaID

```mermaid
flowchart LR
    subgraph DGA["DGA Digital ID"]
        direction TB
        D1["📧 ติดต่อ DGA"]
        D2["📄 ส่งเอกสาร 1 ฉบับ"]
        D3["🔑 รับ client_id + secret"]
        D4["💻 เขียน code OIDC<br/>(~200 lines)"]
        D5["🚀 Go Live"]
        D1 --> D2 --> D3 --> D4 --> D5
    end

    subgraph THAID["ThaID"]
        direction TB
        T1["📧 ติดต่อ DOPA"]
        T2["📄 ลงทะเบียน RP"]
        T3["🔑 รับ API Key + Secret"]
        T4["💻 เขียน code QR + Polling<br/>(~300 lines)"]
        T5["🚀 Go Live"]
        T1 --> T2 --> T3 --> T4 --> T5
    end

    style DGA fill:#dcfce7,stroke:#22c55e
    style THAID fill:#dbeafe,stroke:#3b82f6
```

### สรุปตาราง

| หัวข้อ | DGA Digital ID | ThaID |
|--------|---------------|-------|
| **หน่วยงาน** | สพร. (DGA) | กรมการปกครอง (DOPA) |
| **ประเภท** | Web-based OIDC login | Mobile app-based (QR/biometric) |
| **Protocol** | OpenID Connect (standard) | REST API + QR + Polling |
| **UX Flow** | Browser redirect | QR scan จากแอปมือถือ |
| **Biometric** | ขึ้นกับ IAL level | สแกนใบหน้า/ลายนิ้วมือในแอป |
| **ระยะเวลาเตรียมตัว** | 1-2 สัปดาห์ | 2-4 สัปดาห์ |
| **Credentials** | client_id + client_secret | API Key + Secret |
| **Infrastructure** | HTTPS server ธรรมดา | HTTPS + QR generation + Polling |
| **Code complexity** | ~200 lines (OIDC standard) | ~300 lines (QR + polling) |
| **ข้อมูลที่ได้** | ชื่อ, email, PID, IAL | PID, ชื่อ, วันเกิด, รูปถ่าย |
| **ต้องติดตั้งแอป** | ไม่ (web-based) | ใช่ (ThaID app) |
| **เหมาะกับ** | e-Service, web login | ยืนยันตัวตนระดับสูง, mobile-first |
| **Deep Link** | ไม่มี | มี (thaid:// scheme) |

---

## 4. Recommended Path

```mermaid
flowchart TD
    Q{ต้องการอะไร?}

    Q -->|"Web login / e-Service<br/>ยืนยันตัวตนเบื้องต้น"| DGA["✅ DGA Digital ID<br/>ง่าย เร็ว OIDC standard"]
    Q -->|"ยืนยันตัวตนระดับสูง<br/>ต้องใช้ biometric จากแอป"| THAID["✅ ThaID<br/>QR + biometric ในแอป"]
    Q -->|"ทั้งสองอย่าง"| BOTH["🔄 เริ่มจาก DGA ก่อน<br/>เพิ่ม ThaID ทีหลัง"]

    DGA --> DGA_STEPS["1. ติดต่อ DGA<br/>2. รับ credentials<br/>3. ใช้ demo code ที่มี<br/>4. เปลี่ยน OIDC_MODE=real"]

    THAID --> THAID_STEPS["1. ติดต่อ DOPA<br/>2. ลงทะเบียน RP<br/>3. Implement QR + polling<br/>4. ทดสอบ + Go live"]

    BOTH --> DGA

    style DGA fill:#dcfce7,stroke:#22c55e
    style THAID fill:#dbeafe,stroke:#3b82f6
    style BOTH fill:#fef3c7,stroke:#f59e0b
```

---

## 5. Quick Reference: Production Switchover

### DGA Digital ID

เมื่อได้ credentials จาก DGA แล้ว แค่เปลี่ยน environment variables:

```bash
# จาก mock
OIDC_MODE=mock bun run start

# เป็น production
OIDC_MODE=real \
CLIENT_ID="your-real-client-id" \
CLIENT_SECRET="your-real-client-secret" \
BASE_URL="https://your-domain.go.th" \
bun run start
```

### ThaID

```bash
# จาก mock
THAID_MODE=mock bun run start

# เป็น production
THAID_MODE=real \
THAID_API_KEY="your-api-key" \
THAID_SECRET="your-secret" \
THAID_API_URL="https://api.thaid.go.th" \
BASE_URL="https://your-domain.go.th" \
bun run start
```

---

*Generated: 2026-03-11 | Based on: research-thai-digital-id.md + demo implementation*
