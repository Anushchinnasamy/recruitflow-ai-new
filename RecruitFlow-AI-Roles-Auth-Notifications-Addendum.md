# RecruitFlow AI — Roles, Auth & Notifications (Addendum)

> Layers onto the existing Backend Build Plan. Read this alongside it — phase numbers
> below map to phases already defined; new work is inserted at the right point, not
> tacked on at the end.

---

## 1. Roles in the system (who actually "logs in")

| Role | Logs in? | Can do |
|---|---|---|
| **ADMIN** | Yes | Everything HR can, + manage HR user accounts, view all jobs/audit across the org |
| **HR / RECRUITER** | Yes | Post jobs, view shortlists & exceptions, approve/reject/request-info, view audit for their jobs |
| **CANDIDATE** | **No** | Not a system user at all — just an email address stored on a `Candidate` record. They never authenticate; they only *receive* emails when something happens to their application. |

**Important design decision — say this explicitly in interviews:** I deliberately did **not** build a candidate login portal. Real recruiting platforms (Zoho Recruit, Greenhouse) *do* eventually have one, but adding candidate auth, a candidate-facing UI, and "my applications" views roughly doubles scope for zero RAG/matching learning value. MVP scope = candidates are notified, not logged-in users. This is a documented **future scope** item, not an oversight — good to say out loud if asked.

---

## 2. Where Auth fits in the phase plan

Insert this as **Phase 7a** — right after Workflow Service (Phase 7), before Notification Service (Phase 8). Reason: approve/reject actions should be attributable to a real HR user (for the audit trail) before you build the thing that emails people about those decisions.

### Phase 7a — Auth & User Management

**Goal:** HR/Admin can register, log in, and their identity flows into every protected action.

**Build:**
- **Where it lives:** fold into **Workflow Service** rather than spinning up a dedicated Auth microservice. Reasoning to state in interviews: auth-as-a-separate-service is the "correct" large-scale pattern, but for a solo project it's a service with almost no business logic of its own — I chose pragmatism here and can defend the tradeoff (vs. e.g. Matching Service, which has real independent scaling reasons to exist).
- `User` entity: `id, name, email, passwordHash, role (ADMIN|HR)`.
- `POST /auth/register` (Admin-only, or a one-time bootstrap script for your first admin), `POST /auth/login` → issues a **JWT** (role + userId claims).
- Password hashing: BCrypt.
- **Role-based endpoint protection** (Spring Security `@PreAuthorize`):

| Endpoint | Required role |
|---|---|
| `POST /jobs` | HR, ADMIN |
| `POST /matches/{id}/approve\|reject\|request-info` | HR, ADMIN |
| `GET /jobs/{id}/audit` | HR (own jobs), ADMIN (all) |
| `POST /auth/register` | ADMIN only |

- Every `AuditLog` write now records the **actual logged-in HR user** (from the JWT), not a placeholder string.

**Concepts:** authn vs authz, JWT claims, role-based access control (RBAC), password hashing.

**Test (Swagger):** register an HR user → login → get JWT → paste into Swagger's Authorize button → confirm protected endpoints work with the token and **fail with 403** without it or with the wrong role.

**DoD:** every write action in Workflow Service is tied to a real authenticated HR user; role checks enforced.

---

## 3. Notification Service — full rebuild (replaces old Phase 8)

### Phase 8 — Notification Service (expanded)

**Goal:** Real emails, to the right people, at the right moments — not just log entries.

#### 3.1 Who gets emailed, and when

| Trigger event | Recipient | Email |
|---|---|---|
| `matching.completed` | **HR** (optional, toggle-able per job) | "Shortlist ready for [Job Title] — 14 candidates, 3 flagged for review" |
| `decision.made` = APPROVED | **Candidate** | "You've been shortlisted for [Job Title]" |
| `decision.made` = REJECTED | **Candidate** (optional — see 3.3) | Polite rejection notice |
| `decision.made` = INFO_REQUESTED | **Candidate** | "We'd like more information regarding..." + HR's note |
| Enrichment saga stalls / fails permanently | **HR** | "Couldn't find enough candidates for [Job Title] — X found, needs manual sourcing" |

#### 3.2 ⚠️ The real-world caveat you must handle (important for interview defensibility)

**Do not email real GitHub users you sourced without consent.** Someone's public GitHub profile being scored by your system is fine (it's public data, legitimate API use). **Actually sending them an unsolicited "you've been shortlisted!" email is a different action** — it can be a genuine spam/compliance concern (CAN-SPAM, GDPR-adjacent issues) since they never applied or opted in anywhere.

**Correct design (do this):**
- `Candidate.source = INTERNAL` (your seeded data, using your own test emails) → **real email sent.**
- `Candidate.source = GITHUB | EXTERNAL_MOCK` → **notification is logged/simulated only, never actually emailed**, unless you explicitly add a consent flag later.

This distinction is worth **stating out loud** in an interview — it shows you think about production consequences, not just "does the feature work."

#### 3.3 Rejection emails — optional, and worth a toggle

Real platforms are often quiet about rejections (silence, or a generic templated "not moving forward"). Build this as a **per-job HR toggle** (`sendRejectionEmails: boolean` on the Job) rather than always-on — gives you a config-driven feature to talk about, and avoids sending harsh auto-generated rejection reasoning (e.g., "career gap flagged") straight to a candidate, which would be a bad look if it leaked your internal scoring logic.

#### 3.4 Build details

- **SMTP integration:** Spring Boot `JavaMailSender`. For local dev, use **Mailtrap** (free tier, sandboxed — emails never actually leave to real inboxes, you view them in a test dashboard). This is the right free/unlimited-for-dev choice, same reasoning as Ollama — don't risk real sends while building. Swap to real SMTP (Gmail app password, or SES) only right before your final demo.
- **Templates:** Thymeleaf HTML email templates — one per notification type (`shortlisted.html`, `rejected.html`, `info-requested.html`, `hr-shortlist-ready.html`). Keeps content out of Java code.
- **Kafka consumers:** subscribe to `matching.completed` and `decision.made`; branch on decision type; resolve recipient + template; render; send.
- **Notification log table:** `id, recipientEmail, type, status (SENT|FAILED|SIMULATED), relatedJobId, relatedMatchId, sentAt`. `SIMULATED` status is exactly the GitHub-sourced case from 3.2 — logged, not actually sent.
- **Retry:** failed sends retried with backoff (reuse Resilience4j from Phase 9e once that's built); after max retries, mark `FAILED` and leave in the log for manual follow-up — don't silently drop.
- **(Optional, if time allows) WebSocket push for HR:** live "shortlist ready" toast in the future dashboard, in addition to email — nice frontend integration point later.

**Concepts:** event-driven fan-out, templated transactional email, **consent/compliance awareness in system design**, retry-with-backoff, simulated vs. real side-effects (a genuinely good pattern to know — same idea as a payment system's "sandbox mode").

**Test (Swagger + Mailtrap dashboard):**
1. Approve a match for an `INTERNAL` candidate → check Mailtrap inbox → email received.
2. Approve a match for a `GITHUB`-sourced candidate → confirm notification log shows `SIMULATED`, **no** email sent.
3. Trigger `matching.completed` → confirm HR gets the summary email (if toggled on for that job).
4. Kill Mailtrap connectivity temporarily → confirm retry attempts logged, eventual `FAILED` status, no crash.

**DoD:** correct recipient, correct template, correct trigger event, internal-vs-external consent rule enforced, retries work, failures are visible not silent.

---

## 4. Data model additions

```
User                                  Job (add field)
├─ id                                 ├─ ...existing fields
├─ name, email                        └─ send_rejection_emails (bool, default false)
├─ passwordHash
└─ role (ADMIN|HR)

Notification
├─ id
├─ recipientEmail
├─ type (SHORTLISTED|REJECTED|INFO_REQUESTED|HR_SHORTLIST_READY|ENRICHMENT_FAILED)
├─ status (SENT|FAILED|SIMULATED)
├─ relatedJobId, relatedMatchId
├─ attempts (int)
└─ sentAt
```

`AuditLog.actor` now stores the real `User.id`/email instead of a placeholder — tightens up the audit trail from the earlier design.

---

## 5. Updated phase → concept map (additions only)

| Phase | New concept unlocked |
|---|---|
| 7a | AuthN/AuthZ, JWT, RBAC, service-scope pragmatism (auth folded into Workflow, not its own service — and why) |
| 8 (expanded) | Transactional email architecture, **consent-aware notification design**, simulated-vs-real side effects, retry/backoff |

---

## 6. What to tell interviewers about this part specifically

Two strong, specific talking points come out of this addendum — better than generic "I built microservices":

1. *"I distinguished between internally-sourced and externally-sourced candidates when deciding whether to actually send an email — sourcing someone's public profile for matching is fine, but emailing them without consent isn't, so external matches are logged as simulated notifications instead."*
2. *"I used a sandboxed SMTP provider during development so I could build and test the full notification pipeline without risk of emailing real people by accident, and only pointed it at a real provider right before the final demo."*

Both are the kind of answer that separates "built a CRUD app with AI bolted on" from "thought about the system's real-world edges."
