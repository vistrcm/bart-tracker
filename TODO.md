# TODO — Live progress data from a Google Sheet

**Decision (2026-06-14):** move progress data from the committed `data/progress.json`
to a Google Sheet, served as JSON by a Google Apps Script **web app**.

- Sheet stays **fully private**; only the web app `/exec` endpoint is public.
- Web app deploy config: `executeAs: USER_DEPLOYING` (run as me) + `access: ANYONE_ANONYMOUS`.
- Tooling: `clasp` (installed via mise); project lives in `apps-script/`.
- Read-only for now (editing happens in the sheet).

## Now — prove the deploy pipeline ✅ DONE (2026-06-14)
- [x] Install clasp via mise (v3.3.0)
- [x] `clasp login` (vist.rcm@gmail.com) + enable Apps Script API at script.google.com/home/usersettings
- [x] Create `apps-script/` + clasp standalone project
- [x] `appsscript.json`: `webapp` access=ANYONE_ANONYMOUS, executeAs=USER_DEPLOYING
- [x] Stub `doGet` returning JSON (throwaway smoke test)
- [x] `clasp push` + deploy; confirmed `/exec` returns JSON + `access-control-allow-origin: *`

**Deployment (not secret — public by design):**
- scriptId: `1GrHX8PXRJPDSKIQUtorfBEriulPpfuYc9P4JlWMwhjrD2x7oxW9TKpcE`
- deploymentId (@1): `AKfycbzUfOvK14ZgllCKUDE7MXPj6kFEOI2qGUxR5YCsSubuAunvJJZYZxD-vB4oKul3tJPE`
- web app: `https://script.google.com/macros/s/AKfycbzUfOvK14ZgllCKUDE7MXPj6kFEOI2qGUxR5YCsSubuAunvJJZYZxD-vB4oKul3tJPE/exec`
- redeploy to SAME url: `clasp update-deployment <deploymentId>` (keeps `/exec` stable)

## Next — real implementation
- [x] `doGet` reads the private sheet → returns `{segments: {...}}` (live data confirmed via /exec)
- [x] Authorized full `spreadsheets` scope (accepted for now; readonly = advanced-service rewrite, deferred)
- [ ] Fix dropped `dates`: Date column is TEXT not a date cell → handle "MM/DD/YYYY" string in rowToSegment
- [ ] Frontend: fetch the `/exec` URL instead of `data/progress.json` (`index.html:172`)
- [ ] Decide server-side caching (`CacheService`) only if needed
