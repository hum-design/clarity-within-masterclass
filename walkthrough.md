# Security Summary

**Reviewed Files**: 11 (`index.html`, `vite.config.ts`, `package.json`, `firestore.rules`, `firebase-blueprint.json`, `src/firebase.ts`, `src/App.tsx`, `src/data/masterclassData.ts`, `src/components/HostDashboard.tsx`, `src/components/ErrorBoundary.tsx`, `public/assets/aistudio/*`)
**Issues Resolved**: 4

### Issues Resolved
| Area | File | Line | What Was Happening | Impact | Status | How It Was Fixed |
|---|---|---|---|---|---|---|
| Publicly Exposed Internal Files | `public/assets/aistudio/` | — | 19 unused source, blueprint, config, and duplicate reference files (including personal email references and internal prompts) were inside the public static folder and copied into the deployed site. | High | Fixed | Removed all 19 non-media files from `public/assets/aistudio/`, leaving only the 5 media assets needed by the live website. |
| Host Email Disclosure in Public UI | `src/components/HostDashboard.tsx` | 341–374 | The sign-in modal displayed the host's personal Google admin email address publicly to any unauthenticated visitor. | Medium | Fixed | Updated unauthenticated and unauthorized messages to reference "the authorized host Google account" without disclosing the admin email address. |
| Missing Referrer Policy & Submission Throttling | `index.html`, `src/App.tsx` | 6, 571–586 | Outbound links lacked a referrer policy header, and rapid repeat form submissions or control/angle-bracket characters in names were not throttled or filtered client-side. | Medium | Fixed | Added `<meta name="referrer" content="strict-origin-when-cross-origin" />`, stripped control characters, enforced `^[^<>\r\n\t]{2,100}$` on names in both frontend and Firestore rules, and added a 30-second submission cooldown. |
| Unvalidated Dynamic Contact Links | `src/components/HostDashboard.tsx` | 485–516 | Clickable `wa.me` and `mailto:` links rendered from stored registration records did not re-validate their format before building `href` values. | Low | Fixed | Added strict digit-length (`10–18`) and email-pattern checks plus `encodeURIComponent` before rendering clickable links. |

### Safeguards Verified
| Area | File | How It's Protected |
|---|---|---|
| API Keys & Secrets | `src/`, `vite.config.ts`, `.env.example` | Zero private API keys or server secrets (such as `GEMINI_API_KEY`) exist in the frontend bundle. Only standard public Firebase web app identifiers are loaded from `firebase-applet-config.json`, while actual access control is enforced server-side in Firestore. |
| Database Access Control | `firestore.rules` | Default-deny catch-all rule blocks all unspecified paths. Reading, listing, and deleting registrations require verified Google sign-in from the authorized host account (`email_verified == true`), and updates are permanently disabled. |
| Registration Data Validation | `firestore.rules`, `src/App.tsx` | Every registration write must match an exact 7-field allowlist, bounded string lengths, phone/email/name regexes, explicit consent booleans, and a server-assigned timestamp (`request.time`). |
| Browser Storage Privacy | `src/App.tsx` | Only a masked confirmation (`firstName`, `••••••3210`, timestamp) is stored in `localStorage`; plaintext WhatsApp numbers and emails are never written to browser storage, and legacy keys are purged automatically. |
| CSV Export Safety | `src/components/HostDashboard.tsx` | Spreadsheet formula prefixes (`=`, `+`, `-`, `@`, tab, carriage return) are neutralized before exporting registrations to CSV. |
| Dependency Audit | `package.json`, `bun.lock` | Ran `bun audit`. The only reported advisory is in `@grpc/grpc-js` (a Node-only transitive dependency of `firebase`), which is not included in the browser production bundle. |

## PoC Verification

### Publicly Exposed Internal Reference Files

#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive File Exposure in Public Directory |
| Impact | High |
| Affected File | `public/assets/aistudio/` |
| Test Scenario | Requesting `/assets/aistudio/project_blueprint_97621df5.md` or `/assets/aistudio/.env_b6d12c72.example` on the deployed site |

#### How It Was Fixed
Removed all 19 unused source, blueprint, walkthrough, and configuration files from `public/assets/aistudio/`, keeping only the 5 public media files rendered by the application (`logo_76023b13.png`, `humaira_3e12ec9e.jpg`, `gist_31796896.mp4`, `poster_ead4dde4.jpg`, and `og-image_b1775b0a.jpg`).

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | A visitor requests `/assets/aistudio/project_blueprint_97621df5.md` or `/assets/aistudio/App_de097bdc.tsx` | Static asset server checks `dist/assets/aistudio/` |
| 2 | Only the 5 approved media files exist in `public/assets/aistudio/` and `dist/assets/aistudio/` | File does not exist in build output |
| 3 | Final result | **Handled Safely** (no internal notes or source files served) |

#### Conclusion
**Fix Verified** - Internal documentation, source files, and environment templates can no longer be fetched from the public web directory.

### Host Admin Email Disclosure & Database Access Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Sensitive Account Info Disclosure & Unauthorized Read Attempt |
| Impact | Medium |
| Affected File | `src/components/HostDashboard.tsx:341`, `firestore.rules:21` |
| Test Scenario | An unauthenticated visitor or non-host Google user opens the Host Dashboard and attempts to read `/registrations` |

#### How It Was Fixed
Removed the host's personal email from unauthenticated and unauthorized UI messages in `HostDashboard.tsx`, while keeping Firestore's `isAdmin()` rule enforcing verified host identity server-side.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Visitor opens the Host Dashboard modal from the footer | Renders generic "Host Sign-In" prompt with no admin email shown |
| 2 | Non-host user signs in with Google | `isAuthorizedHost` evaluates to `false`; no Firestore listener is attached |
| 3 | Even if the client is bypassed and Firestore is queried directly | `firestore.rules` rejects `get`, `list`, and `delete` unless `request.auth.token.email` matches the host AND `email_verified == true` |

#### Conclusion
**Fix Verified** - Neither the admin email address nor any attendee PII is exposed to visitors or non-host accounts.

### Name Injection & Rapid Form Submission Guard

#### Summary
| Field | Value |
|---|---|
| Issue Type | Malformed Input / Rapid Registration Flooding |
| Impact | Medium |
| Affected File | `src/App.tsx:571`, `firestore.rules:50` |
| Test Scenario | Submitting `name: "<img src=x onerror=alert(1)>"` or sending repeated submissions within 30 seconds |

#### How It Was Fixed
Added control-character stripping, synced `^[^<>\r\n\t]{2,100}$` validation across both `src/App.tsx` and `firestore.rules`, and enforced a 30-second client submission cooldown alongside the existing honeypot field.

#### Step-by-Step Trace
| Step | What Happens in the Code | Outcome |
|---|---|---|
| 1 | Malicious input `<img src=x onerror=alert(1)>` enters `handleSubmit` at `src/App.tsx:568` | Checked against `REGISTRATION_LIMITS.namePattern` |
| 2 | Angle brackets `<` and `>` fail the regex check at `src/App.tsx:588` | Submission blocked with validation message before calling Firestore |
| 3 | If sent directly to Firestore bypassing the UI | `isValidRegistration()` in `firestore.rules:50` rejects the write with `PERMISSION_DENIED` |
| 4 | A second valid submission within 30 seconds hits `COOLDOWN_KEY` check at `src/App.tsx:572` | Rejected locally until cooldown expires |

#### Conclusion
**Fix Verified** - Malformed name payloads are blocked at both the browser and database layers, and rapid repeat clicks cannot spam registrations.
