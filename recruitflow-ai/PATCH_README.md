# RecruitFlow resume PDF extraction patch
Fixes ReportLab PDFs (ASCII85+Flate) showing "Ria could not read text".
Frontend now uses pdfjs-dist with locally bundled worker; backend adds ASCII85 decode + safe manual parser.
Apply: extract over recruitflow-ai folder, then:
```powershell
cd $HOME\recruitflow-ai\frontend
npm install
npm run dev
```
Hard refresh Ctrl+Shift+R, re-upload resume. Backend: rebuild/restart candidate-service if running backend.
