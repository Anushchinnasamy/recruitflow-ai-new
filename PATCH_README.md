# RecruitFlow patch — salary package + AI invitations (backend-only)

## What's new
- Job salary package: min/max CTC, currency, fixed/variable %, benefits, disclose toggle (hidden from candidates when off).
- AI matches are **Suggested talent pool**, not applicants. Pipeline/analytics = actual applications only.
- On job publish/ranking, registered candidates scoring **>=70** get an invitation (in-app notification + email if SMTP configured), max 3/week, opt-in respected, dedupe, 14-day expiry. Candidate: Invited to apply card, Apply / Not interested. HR: invited/viewed/applied conversion.

## Apply (rebuild required)
Extract over `recruitflow-ai` folder, then:
```powershell
cd $HOME\recruitflow-ai
.\remove-local-demo.ps1
.\stop-all-laptop.ps1
powershell -ExecutionPolicy Bypass -File .\start-all-laptop.ps1 -Rebuild
```
Hard refresh http://localhost:5174. Sign in HR demo@recruitflow.ai / demo1234 or candidate candidate@recruitflow.ai / candidate1234, or register new.

## Test
1. HR create job with salary package, disclose on/off.
2. Candidate profile: Job alerts opt-in on, complete profile/resume.
3. HR publish matching job; candidate scoring >=70 sees Invited to apply + notification badge; below 70 no invite.
4. Candidate Apply -> appears in HR Applicants + Pipeline; before applying only in Suggested talent pool / Invitations.
5. HR Job detail -> Invitations conversion stats.

Email: real email only if NOTIFICATION_MAIL_MODE=smtp + MAIL_USERNAME/MAIL_PASSWORD set; otherwise in-app only (logged).
