# ITConnect End-to-End Encryption (E2EE) Architecture Specification

> Document: `docs/E2EE.md`  
> Author: Lead Security & Full-Stack Architect  
> Status: Proposed (Awaiting Review & Approval)

---

## 1. Overview & Objective

To provide WhatsApp-grade privacy for personal 1:1 and group communications, ITConnect implements **End-to-End Encryption (E2EE)** based on modern cryptographic primitives (Web Crypto API & libsodium standard). In this model:
- **Only the conversation participants** possess the private cryptographic keys needed to decrypt and read message contents, voice notes, and attachments.
- **The server (Supabase / Render)** operates solely as an untrusted blind relay and encrypted blob store. Even with full database access, no administrator or third party can read encrypted message contents.

---

## 2. Cryptographic Primitives

ITConnect uses industry-standard, hardware-accelerated algorithms supported natively in browsers and mobile operating systems:

| Function | Primitive / Algorithm | Standard |
|---|---|---|
| **Identity & Key Exchange** | ECDH (Elliptic Curve Diffie-Hellman) over Curve25519 / NIST P-256 | RFC 7748 / FIPS 186-4 |
| **Symmetric Payload Cipher**| AES-256-GCM (Galois/Counter Mode) with 128-bit authentication tag | NIST SP 800-38D |
| **Key Derivation (KDF)** | HKDF-SHA256 (HMAC-based Key Derivation Function) | RFC 5869 |
| **Digital Signatures** | Ed25519 / ECDSA with SHA-256 | RFC 8032 |
| **Password Key Wrapping** | PBKDF2 with SHA-256 (600,000 iterations) | OWASP 2024 Guidelines |

---

## 3. Key Hierarchy & Architecture

```
User Identity Keypair (IK)
       │
       ├── Signed Prekey (SPK) [Rotated every 14 days]
       │
       └── One-Time Prekeys (OPK) [100 keys generated on registration]
```

### 3.1 Key Storage & Public Directory
- **Public Keys**: Stored in public table `public.user_crypto_identities`:
  - `identity_public_key` (Base64)
  - `signed_prekey` (Base64)
  - `prekey_signature` (Base64)
  - `one_time_prekeys` (Array of Base64 public keys)
- **Private Keys**: Stored **strictly client-side**:
  - Web: IndexedDB encrypted with a master key derived from the user's secret recovery passphrase.
  - Mobile: Flutter Secure Storage (iOS Keychain / Android EncryptedSharedPreferences).

---

## 4. Message Encryption & Decryption Flow

### 4.1 Establishing Session (X3DH - Extended Triple Diffie-Hellman)
When User A initiates a personal chat with User B:
1. User A downloads User B's public bundle (`IK_B`, `SPK_B`, `OPK_B`) from Supabase.
2. User A generates an ephemeral keypair (`EK_A`).
3. User A computes the shared master secret:
   ```
   DH1 = ECDH(IK_A_priv, SPK_B_pub)
   DH2 = ECDH(EK_A_priv, IK_B_pub)
   DH3 = ECDH(EK_A_priv, SPK_B_pub)
   DH4 = ECDH(EK_A_priv, OPK_B_pub)
   MasterKey = HKDF(DH1 || DH2 || DH3 || DH4)
   ```
4. User A initializes a Double Ratchet session.

### 4.2 Message Encryption (Double Ratchet)
1. For every message, the sending ratchet advances, generating a single-use message encryption key `MK`.
2. Plaintext payload (text, media metadata, reply pointer) is encrypted:
   ```
   Ciphertext = AES-256-GCM.Encrypt(Key = MK, Plaintext = Payload, IV = 96-bit random nonce)
   ```
3. Message row stored in `public.messages`:
   - `content`: Base64 ciphertext
   - `iv`: Base64 nonce
   - `ratchet_public_key`: User A's current ratchet public key
   - `is_encrypted`: `true`

### 4.3 Media & Voice Notes Encryption
1. Attachments and voice recordings are encrypted on the client using a random 256-bit symmetric key `K_file` before upload to `message-attachments` bucket.
2. The encrypted file is uploaded as raw bytes.
3. `K_file` and the file's SHA-256 hash are included inside the encrypted message payload.
4. The recipient downloads the encrypted file and decrypts it locally in memory.

---

## 5. Security Invariants & Protections

1. **Forward Secrecy**: Compromise of current keys does not expose past messages because previous ratchet keys are destroyed immediately after decryption.
2. **Break-in Recovery**: Even if an active session key is leaked, the Double Ratchet automatically recovers security upon the next message exchange.
3. **Safety Number Verification**: Both users can compare a 60-digit QR / fingerprint string (derived from `SHA512(IK_A || IK_B)`) to verify that no man-in-the-middle exists.

---

## 6. Implementation Stages

- **Stage 1 (Current)**: E2E banner, safety dialogs, and verification placeholders active in web and mobile.
- **Stage 2 (Next)**: Client-side Web Crypto helper `lib/crypto-e2ee.ts` for keypair generation and symmetric AES-GCM wrapping.
- **Stage 3**: Full Double Ratchet rollout for 1:1 chats.
