# Code for this page: `/login`

| What you want to change | Open this file |
|---|---|
| Login UI (email / phone / `admin`) | `page.tsx` |
| Shared layout, fields, notices, Google button, strength meter | `AuthShell.tsx` |
| Password field (show/hide) | `src/components/ui/PasswordInput.tsx` |
| Email/phone parsing + lookup | `src/lib/identity.ts`, `src/lib/identityDb.ts` |
| Sign up | `src/app/login/signup/page.tsx` → `/login/signup` |
| Forgot / reset password | `src/app/login/forgot-password/page.tsx` → `/login/forgot-password` (email → code → new password) |
| Legacy reset link | `src/app/login/reset-password/page.tsx` → `/login/reset-password` (redirects to forgot flow) |
| Change password | `/profile` (Edit Profile) |
| Approvals + per-user permissions | `src/app/admin/page.tsx` |
| Manage categories | `src/app/admin/page.tsx` |
| Auth options, seed admin | `src/lib/auth.ts` |
| Mail (Resend) + reset codes | `src/lib/mail.ts`, `src/lib/passwordReset.ts` |
| Permission flags | `src/lib/permissions.ts` |
| Route gate | `src/proxy.ts` |
