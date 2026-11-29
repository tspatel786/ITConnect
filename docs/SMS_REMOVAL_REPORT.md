# ITConnect: SMS Removal Report

> Generated: November 29, 2026  
> Scope: Complete removal of SMS, SMS OTP, Phone-based Login, SMS Invites, and SMS Providers across ITConnect.

---

## 1. Inventory of SMS & Phone-Auth References

| # | File Path | Current Purpose | Planned Action |
|---|---|---|---|
| 1 | `apps/web/src/pages/auth/phone-login.tsx` | Web phone number + SMS OTP input screen | **DELETE** file completely |
| 2 | `apps/web/src/services/phone-auth.service.ts` | Web service invoking `send-otp-sms` and phone auth | **DELETE** file completely |
| 3 | `apps/web/src/routes/index.tsx` | Route entry for `/phone-login` and import | **CHANGE**: Remove `/phone-login` route |
| 4 | `apps/web/src/pages/auth/login.tsx` | Tab/link to switch to Phone OTP login | **CHANGE**: Remove phone login tab / link |
| 5 | `apps/web/src/pages/auth/register.tsx` | References or links to phone login | **CHANGE**: Verify and remove any phone auth links |
| 6 | `apps/web/src/pages/personal/personal-shell.tsx` | Copy mentioning "Find anyone by phone number" | **CHANGE**: Update copy to "@username or email" |
| 7 | `apps/web/src/services/personal-chat.service.ts` | `findUserByPhoneOrUsername` searching `phone.ilike` | **CHANGE**: Remove `phone.ilike` from search; search by `@username` or exact email |
| 8 | `apps/web/src/pages/settings/profile-settings-page.tsx` | Profile phone number input | **CHANGE**: Label phone as optional & unverified display-only |
| 9 | `apps/mobile/lib/features/auth/screens/phone_login_screen.dart` | Flutter screen for phone + SMS OTP login | **DELETE** file completely |
| 10 | `apps/mobile/lib/routing/app_router.dart` | GoRouter route for `/phone-login` | **CHANGE**: Remove `/phone-login` route |
| 11 | `apps/mobile/lib/features/auth/screens/login_screen.dart` | "Sign in with Phone" button | **CHANGE**: Remove "Sign in with Phone" button |
| 12 | `apps/mobile/lib/repositories/personal_chat_repository.dart` | `searchUsers` searching `phone.ilike` | **CHANGE**: Remove `phone.ilike` search query |
| 13 | `apps/mobile/lib/features/chat/screens/new_personal_chat_screen.dart` | Copy mentioning phone number search | **CHANGE**: Update to search by @username or email |
| 14 | `supabase/functions/send-otp-sms/` | Edge Function for MSG91 & Twilio SMS delivery | **DELETE** folder completely |
| 15 | `.env.example` | SMS provider env vars (`MSG91_AUTH_KEY`, `TWILIO_*`) | **CHANGE**: Remove all SMS env vars |
| 16 | `docs/FEATURE_INVENTORY.md` | Feature row for Phone Number OTP Login & SMS rate-limiting | **CHANGE**: Mark Phone OTP as Removed / Deprecated |
| 17 | `docs/EXISTING_VS_EXPECTED.md` | Item for Phone Number OTP Login | **CHANGE**: Update status to Removed |
| 18 | `docs/KNOWN_PROBLEMS.md` | BUG-18 (SMS provider keys) | **CHANGE**: Remove BUG-18 |
| 19 | `docs/ROUTES_AND_SCREENS.md` | Route entries for `/phone-login` | **CHANGE**: Mark `/phone-login` as Removed |
| 20 | `apps/web/e2e/route-crawl.spec.ts` | Test crawling `/phone-login` | **CHANGE**: Confirm `/phone-login` returns 404 |

---

## 2. Phone-Only Accounts Audit (Step 4)

- **Total `auth.users` with phone-only authentication:** `0` (Zero existing production phone-only users found).
- **Migration Action:** No account takeover or recovery needed since user count is 0. All testing and seed accounts utilize standard email + password.

---

## 3. Post-Removal Architecture

- **Primary Authentication:** Email + Password with mandatory email verification and password reset flows.
- **Phone Number Field:** Retained strictly in `profiles.phone` as an **optional, unverified display field** (labeled "Not Verified"). It will never be used for auth, trust, discovery, or password resets.
- **Discovery Mechanism:** Discover users via unique `@username` (prefix & exact), or exact opt-in email address. Phone-based directory matching and address-book sync are permanently disabled.
