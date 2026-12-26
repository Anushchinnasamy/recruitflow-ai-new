# RecruitFlow AI — run on your laptop

Meet **Ria — Recruit Intelligence Agent**. Ria is labelled wherever AI is used:
resume parsing, job recommendations, match score, reasoning, JD extraction and
shortlist preparation. AI activity notifications appear in the app and
auto-dismiss after 10 seconds (close button included).

## Quick view (frontend)
Prerequisite: Node.js 20+

Unzip, then in Windows PowerShell from the unzipped folder:
```powershell
cd recruitflow-ai
.\start-frontend.ps1
```
Or manually:
```powershell
cd recruitflow-ai\frontend
npm install
npm run dev
```
Open http://localhost:5174

### Test accounts
- **Candidate:** `candidate@recruitflow.ai` / `candidate1234`
  - Public careers: http://localhost:5174/careers
  - Candidate login: http://localhost:5174/candidate/login
  - Candidate signup: http://localhost:5174/candidate/signup
- **HR:** `demo@recruitflow.ai` / `demo1234`
- **Backend admin:** `admin@recruitflow.test` / `ChangeMe123!`

### Candidate test flow
1. Create a new candidate account. Dashboard should **not** show recommended
   jobs yet — it shows “Complete your profile to see jobs recommended for you”
   with progress, missing fields and resume/manual CTAs.
2. Open Profile. Use **Complete with resume**: Ria reads the resume, shows an
   extracted preview (skills, role, experience, location, summary), then
   **Apply to profile** fills the form for review before saving.
3. Add skills with smart search: type `spr`, `rag` or `jva`, use ↑/↓ + Enter,
   remove chips, or add a custom skill.
4. Recommendations unlock after at least 3 skills plus two of experience,
   location, current role or resume.
5. Browse jobs → Apply. Ria compares you with the role and prepares the match
   score and reasoning. Track status in My Applications.
6. Sign in as HR → Pipeline → Candidate applications → change status; sign
   back in as candidate to see the updated timeline.

Design: one light palette (indigo primary + neutrals), Inter throughout,
consistent cards/buttons/radius across candidate and HR, local illustrations,
page/card animations, spinner + skeleton loading states.

## Full backend
Prerequisites: JDK 17+ (21 works), Maven 3.9+, PostgreSQL 16.
Create database `recruitflow_local`, set env vars from `.env.example`
(DB_URL/DB_USERNAME/DB_PASSWORD, optional GEMINI_API_KEY), then:
```powershell
mvn -DskipTests package
```
Start jars in order: config-server (9888), eureka-server (9761), ai-service (9081),
candidate-service (9082), matching-service (9083), job-service (9084),
enrichment-service (9085), workflow-service (9086), notification-service (9087),
api-gateway (9080). Each: `java -Xmx128m -jar <module>\target\<module>-0.0.1-SNAPSHOT.jar --spring.profiles.active=local`
No Kafka/Redis required. See LOCAL_RUN.md for details.

## Gemini API key (optional, for live AI)
Set the key in your environment — never paste it in chat or commit it:
```powershell
$env:GEMINI_API_KEY = "<your key from Google AI Studio>"
# optional: $env:GEMINI_MODEL = "gemini-2.0-flash"
```
Then restart the backend (ai-service at minimum).

## Backend-only (no local/demo fallback)
Frontend talks only to the gateway at http://localhost:9080. If the backend
is down, screens show "Backend unavailable" with retry — no fake data and no
local login. Browser storage is only the auth token, theme and application
draft. Seeded backend accounts (created in PostgreSQL on workflow-service
boot): HR workspace demo@recruitflow.ai / demo1234, candidate
candidate@recruitflow.ai / candidate1234, admin admin@recruitflow.test /
ChangeMe123!. Or register a new candidate account. Accounts created earlier
while the backend was down were local-only and no longer exist — register
again against the backend.
