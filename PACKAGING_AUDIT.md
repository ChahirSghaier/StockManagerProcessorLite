# Phase 3.0 — Packaging & Deployment Architecture Audit

> Date: 2026-07-08
> Scope: READ ONLY — no code modifications
> Build baseline: 649 tests passing, Phase 2C closed

---

## 1. Current Architecture

```
┌──────────────────────────────────────────────────────────────────┐
│                     SMP Lite Desktop Application                  │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Electron Shell (main.cjs)                                  │  │
│  │  • Spawns backend JVM process (child_process.spawn)         │  │
│  │  • Hosts Angular SPA in BrowserWindow (smp:// protocol)     │  │
│  │  • IPC bridge (preload.cjs) for hardware ID, queue, i18n    │  │
│  │  • Auto-updater (electron-updater)                          │  │
│  │  • Offline queue + replay engine                            │  │
│  └──────────┬────────────────────────────────────────┬─────────┘  │
│             │                                        │            │
│             ▼                                        ▼            │
│  ┌─────────────────────┐              ┌─────────────────────────┐ │
│  │  Angular SPA         │              │  Spring Boot Backend    │ │
│  │  (dist/my-stocky/)   │  HTTP API    │  - H2 file DB           │ │
│  │  - Ionic UI          │◄────────────►│  - JWT auth             │ │
│  │  - i18n (fr/en/ar)   │              │  - SQLite profile (noop)│ │
│  │  - License mgmt       │              │  - Port 8080            │ │
│  └──────────────────────┘              └─────────────────────────┘ │
│                                                                    │
│  ┌────────────────────────────────────────────────────────────┐  │
│  │  Bundled Resources: resources/backend.jar + resources/jre/  │  │
│  │  User Data: %APPDATA%/stock-manager-processor-lite/          │  │
│  └────────────────────────────────────────────────────────────┘  │
└──────────────────────────────────────────────────────────────────┘
```

### 1.1 Technology Stack

| Layer | Technology | Version |
|-------|-----------|---------|
| Desktop shell | Electron | 29.4.6 |
| Frontend | Angular | 17.3.x + Ionic 8.8.x |
| Backend | Spring Boot | 3.2.2 |
| Java (bundled) | JDK 17 (jlink minimal JRE) | 17 |
| Database | H2 (file-based, MVStore) | — |
| Installer | electron-builder + NSIS | 24.13.3 |
| Auto-update | electron-updater | 6.8.9 |
| Obfuscation | javascript-obfuscator | 5.4.3 |

### 1.2 Key File Inventory

| Layer | Primary Files | Purpose |
|-------|--------------|---------|
| **Build orchestration** | `build.ps1`, `package.json` scripts | Build backend JAR + Electron package |
| **Preflight** | `scripts/pack-preflight.cjs`, `scripts/pack-postcheck.cjs` | Validate before/after packaging |
| **Backend bundling** | `scripts/prepare-backend.cjs`, `scripts/bundle-jre.ps1` | Copy JAR + jlink JRE |
| **Frontend build** | `angular.json`, `scripts/obfuscate.cjs` | Build Angular + obfuscate JS |
| **NSIS installer** | `build/installer.nsh`, `scripts/gen-nsh.js`, `scripts/verify-nsh.js` | Custom installer UI + macros |
| **Electron** | `electron/main.cjs`, `electron/preload.cjs`, `electron/auto-updater.cjs` | Desktop shell |
| **Version sync** | `scripts/sync-version.js` | Sync pom.xml → package.json version |
| **Fallback launchers** | `run-backend.ps1`, `run-backend.bat` | Standalone backend launchers (watchdog) |

---

## 2. Full Installation Flow

### 2.1 Build Pipeline (`desktop:pack`)

```
npm run pack:preflight
  │  └─ Validates: package.json, angular.json, electron/, NSIS assets, JAVA_HOME, jlink
  │
  ├── npm run pack:assets
  │   ├─ sync-version.js       (pom.xml version → package.json + package-lock.json)
  │   ├─ generate-sidebar.js   (creates build/installer-sidebar.bmp programmatically)
  │   └─ verify-nsh.js         (validates installer.nsh LangStrings + encoding)
  │
  ├── npm run bundle:prepare
  │   ├─ npm run backend:build  (mvnw clean package -DskipTests -q)
  │   └─ prepare-backend.cjs    (copies target/*.jar → resources/backend.jar, min 10MB)
  │
  ├── npm run bundle:jre
  │   └─ bundle-jre.ps1         (jlink --module-path ... --add-modules 36 modules → resources/jre)
  │
  ├── npm run pack:frontend
  │   ├─ ng build --configuration production    (Angular → dist/my-stocky/browser/)
  │   └─ obfuscate.cjs                          (javascript-obfuscator on all .js except polyfills)
  │
  ├── electron-builder --win nsis
  │   └─ package.json build.nsis config → release/SMPL-Setup-{version}.exe
  │
  └── npm run pack:postcheck
      └─ Validates: installer .exe + .blockmap, win-unpacked/ EXE, backend.jar, java.exe
```

### 2.2 NSIS Installer Experience

| Step | Screen | User Interaction |
|------|--------|-----------------|
| 0 | Language selection | MUI_LANGDLL: FR (1036), EN (1033), AR (1025) |
| 1 | `customInit` | Detects existing install via registry → auto-selects install dir |
| 2 | Welcome / Update page | `customWelcomePage`: shows different text for fresh vs update |
| 3 | License page | `licensePage`: EULA text (readonly) + accept checkbox (disables Next) |
| 4 | Install directory | Electron-builder default (perMachine=false → %LOCALAPPDATA%/Programs/) |
| 5 | Components page | `compPage`: Desktop shortcut, Start Menu shortcut, Auto-start at Windows boot |
| 6 | Install | Electron-builder file extraction |
| 7 | `customInstall` | Writes registry: InstallLocation, Version, Executable, UserDataPath; creates shortcuts |
| 8 | Finish | `runAfterFinish=true` launches SMP Lite |

### 2.3 Uninstall Experience

| Step | Screen | User Interaction |
|------|--------|-----------------|
| 1 | Uninstall welcome | `customUnWelcomePage`: warning + confirm checkbox + data preservation radio |
| 2 | `customUnInstall` | Deletes auto-start reg, desktop shortcut, Start Menu folder, app reg key |
| 3 | Data cleanup | If "Delete data" chosen: removes `%APPDATA%/stock-manager-processor-lite` (+ 3 fallback paths) |

**4 legacy data paths** are checked for cleanup:
- `%APPDATA%\stock-manager-processor-lite`
- `%LOCALAPPDATA%\stock-manager-processor-lite`
- `%APPDATA%\Stock Manager Processor Lite`
- `%LOCALAPPDATA%\Stock Manager Processor Lite`
- `%APPDATA%\SMP Lite`
- `%LOCALAPPDATA%\SMP Lite`

---

## 3. Full Startup Flow

### 3.1 Electron Boot Sequence

```
app.whenReady()
  │
  ├── if !isDev:
  │   ├── protocol.handle('smp', ...)        ← serves Angular from asar
  │   ├── ensureDirs()                         ← creates userData/logs, tmp, queue
  │   ├── killStaleBackend(8080)               ← netstat + SIGTERM
  │   ├── isPortInUse(8080)                    ← netstat-based fallback port discovery
  │   ├── setBackendPort(port)                 ← defaults 8080, fallback 8081..8090
  │   ├── startBackend()                       ← spawn(java, [-Xmx512m, ..., -jar, backend.jar])
  │   │   └─ JVM args:
  │   │       -Xmx512m -Xms128m
  │   │       -XX:+ExitOnOutOfMemoryError
  │   │       -XX:+UseStringDeduplication
  │   │       -Dspring.profiles.active=sqlite    ← NO-OP: no sqlite profile exists
  │   │       -Dserver.port={BACKEND_PORT}
  │   │       -Djava.io.tmpdir={userData}/tmp
  │   │       [-Dspring.jpa.hibernate.ddl-auto=none]  ← conditional on smplite.db existing
  │   │       -jar {resources}/backend.jar
  │   └─ cwd = userData
  │
  ├── createWindow()
  │   ├─ if isDev: loadURL('http://localhost:4200') + DevTools
  │   └─ if !isDev: loadURL('smp://app/dist/my-stocky/browser/index.html')
  │
  └── if !isDev:
      ├── initAutoUpdater()                    ← starts periodic update check (6h interval)
      └── waitAndNotifyBackend()               ← polls /api/setup/status every 600ms, 120s timeout
```

### 3.2 Backend Health Check Contract

```
GET /api/setup/status → 200
{
  "setupRequired": false,
  "adminExists": false,
  "completed": false,
  "step": "PENDING"
}
```

The Electron wait loop expects `{ state: "READY" }` but the actual response uses `setupRequired`/`completed` fields. The response does NOT contain `"state": "READY"` — the health check **never succeeds** as coded. (This is a bug in `main.cjs:257` — `json.state === 'READY'` will never match.)

### 3.3 Offline Queue Replay

After backend ready + renderer UI ready:
```
replayEngine.startReplay()
  → reads all entries from userData/queue/*.jsonl
  → replays each against backend (with exponential backoff: 30s, 2min, 5min, 15min, 30min)
  → discards after 10 retries
```

---

## 4. Current Source of Truth

### 4.1 Versioning

| File | Version | Notes |
|------|---------|-------|
| `MyStocky_backend/pom.xml` | 1.1.0 | **Authoritative** (single source) |
| `MyStocky/package.json` | 1.1.4 | Hardcoded, diverged from pom.xml; sync-version.js fixes during build |
| `MyStocky/package-lock.json` | — | Synced during build |
| `MyStocky/build/installer.nsh` | 1.1.4 | Hardcoded in LangStrings + gen-nsh.js generator |
| `MyStocky_backend/bin/pom.xml` | 1.0.0 | **Stale backup copy** — dangerous divergence |
| `tools/smp-license-manager/...` | — | Generator version 1.1.0 hardcoded in SmpLicenseManager.java |

**Missing**: There is no single version manifest. Version is duplicated across at least 4 files.

### 4.2 Configuration Sources

| Concern | Source | Order of Precedence |
|---------|--------|---------------------|
| Server port | Electron `main.cjs` → `-Dserver.port=` | CLI arg overrides `application.properties` |
| DB | H2 file URL in `application.properties` | Default profile |
| JWT secret | `application.properties` ← env `JWT_SECRET` | Env var override |
| CORS origins | `SecurityConfig.java` (hardcoded) | Java code overrides `application.properties` |
| Active profile | Electron `-Dspring.profiles.active=sqlite` | CLI arg (no matching profile exists) |
| DDL auto | Electron conditional `-Dspring.jpa.hibernate.ddl-auto=none` | CLI arg if `smplite.db` exists (but H2 creates `smplite.mv.db`) |

### 4.3 Environment Variables

| Variable | Used In | Default | Purpose |
|----------|---------|---------|---------|
| `JAVA_HOME` | `bundle-jre.ps1`, `pack-preflight.cjs` | — | JDK path for jlink |
| `JWT_SECRET` | `application.properties` | `DevSecretKeyForSMPLite2026...` | JWT signing key |
| `JWT_EXPIRATION_MS` | `application.properties` | `86400000` | Token expiry |
| `MYSQL_USER` | `application.properties` (mysql profile) | `root` | MySQL auth |
| `MYSQL_PASSWORD` | `application.properties` (mysql profile) | `password` | MySQL auth |
| `CORS_ALLOWED_ORIGIN_PATTERNS` | `application.properties` | `smp://*,http://localhost:*...` | CORS (but overridden by Java code) |
| `LICENSE_SIGNING_SECRET` | `electron/main.cjs` | `smp_lite_prod_secret_key_2024` | License verification |
| `SMP_ELECTRON_DEV` | `electron/main.cjs` | — | Dev mode flag |
| `SMP_UPDATE_URL` | `electron/auto-updater.cjs` | — | Custom update feed URL |

### 4.4 JRE Module Set (jlink)

36 modules bundled (listed in `bundle-jre.ps1`). Critically includes:
- `java.desktop` — needed for AWT/Swing (Tesseract OCR UI)
- `java.sql`, `java.sql.rowset` — JDBC
- `java.management`, `java.management.rmi` — JMX
- `jdk.crypto.*`, `jdk.httpserver` — HTTPS + crypto
- `jdk.unsupported` — internal APIs (may be needed by Hibernate/Spring)

---

## 5. Duplications Detected

### 5.1 CRITICAL: `MyStocky_backend/bin/` — Stale Full Copy

The `bin/` directory is a full copy of the backend project with:

| Item | Stale `bin/` value | Current value |
|------|---------------------|---------------|
| `pom.xml` version | `1.0.0` | `1.1.0` |
| Description | "Spring Boot + MongoDB" | "Spring Boot + MongoDB" (never updated) |
| SSL config | Port **8443**, keystore hardcoded to `D:/DigilutionProjects/SMP/...` | Port 8080, no SSL |
| Database | MongoDB (`spring.data.mongodb.uri=...`) | H2 only |
| Duplicate files | `mvnw`, `mvnw.cmd`, `.mvn/`, `pom.xml`, `src/` | — |

**Risk**: This `bin/` directory could be accidentally used as a Maven root (`cd bin && mvnw spring-boot:run`), starting an old MongoDB-based configuration with SSL on port 8443.

### 5.2 `build` Directory — Artifact Files

Contains unrelated files: `CV_Sghaier_Chahir.pdf.pdf`, `recu-73ac59ba-dd4b-44cc-adfc-cc928f979e78.xlsx`. These are personal documents that should not be in the build assets directory.

### 5.3 Version Duplication

| Where | Value |
|-------|-------|
| `pom.xml` | 1.1.0 |
| `package.json` | 1.1.4 |
| `build/installer.nsh` LangStrings | 1.1.4 |
| `scripts/gen-nsh.js` | 1.1.4 (hardcoded) |
| `tools/smp-license-manager/...` | 1.1.0 |
| `bin/pom.xml` | 1.0.0 |

### 5.4 Launcher Duplication

- `run-backend.ps1` (PowerShell watchdog, targets `https://localhost:8443/api/system/health`, references `target/MyStocky-0.0.1-SNAPSHOT.jar`)
- `run-backend.bat` (batch watchdog, also targets port 8443 + `target/MyStocky-0.0.1-SNAPSHOT.jar`)
- Both reference an **old JAR name** (`MyStocky-0.0.1-SNAPSHOT.jar`) that hasn't existed since the version changed to 1.1.0.

### 5.5 NSIS Installer Generator vs Hand-Maintained

- `scripts/gen-nsh.js` is marked as **DEPRECATED** and generates a simpler installer without update detection, silent mode guards, or error handling.
- The hand-maintained `build/installer.nsh` is the actual source of truth.
- `scripts/fix-nsh-arabic.js` and `scripts/fix-nsh-newlines.js` exist but their fixes are already incorporated into `build/installer.nsh`. They should be considered dead code.

### 5.6 Obfuscation Key

`scripts/obfuscate.cjs` — same static key XOR_SEED "SMPL|LICENSE|ACTIVATION|RSA" used in both `ObfuscateKey.java` and presumably in the backend for license key validation. This is a shared secret between two codebases.

---

## 6. Technical Debt

### 6.1 Dead / Unused Code

| File | Problem |
|------|---------|
| `scripts/gen-nsh.js` | DEPRECATED — marked in header comments, but its generation logic could be confused with the hand-maintained NSH |
| `scripts/fix-nsh-arabic.js` | DEPRECATED — Arabic strings already correct in `build/installer.nsh` |
| `scripts/fix-nsh-newlines.js` | Fix already applied to `build/installer.nsh` |
| `build/installer.nsh` `!macro licensePage` | Generated by gen-nsh.js but not used by Electron Builder (Electron Builder uses its own license page); the hand-maintained NSH doesn't include this macro either |
| `MyStocky_backend/build*.log` (4 files) | Build logs checked into git |
| `dependency-reduced-pom.xml` | Maven shade plugin artifact — should be .gitignored |

### 6.2 Misleading Configuration

| Concern | Current State | Impact |
|---------|--------------|--------|
| `-Dspring.profiles.active=sqlite` | No `sqlite` profile exists in `application.properties` or `pom.xml`. Falls back to H2 defaults. | Misleading name. Should be `h2` or `default`. |
| `smplite.db` existence check | Electron checks for `smplite.db` but H2 creates `smplite.mv.db` | The conditional DDL argument is always skipped. Minor — H2 handles DDL via its own `ddl-auto=update` default. |
| `Health check expects state='READY'` | `main.cjs` waits for `json.state === 'READY'` but `/api/setup/status` returns `setupRequired`, `completed`, `step` fields — no `state` field. | **Bug**: the health check poll loop will never report backend ready, causing the startup spinner to run until timeout (120s). |
| `app.cors.allowed-origin-patterns` property in `application.properties` | Superseded by hardcoded Java config in `SecurityConfig.java` | Dead property, confusing for future maintainers. |

### 6.3 Security Concerns

| Issue | Detail |
|-------|--------|
| License keys in git | `tools/smp-license-manager/private.pem` and `public.pem` committed to repo |
| Obfuscation secret in source | XOR_SEED = "SMPL\|LICENSE\|ACTIVATION\|RSA" in `ObfuscateKey.java` |
| Hardcoded JWT fallback | `jwt.secret=${JWT_SECRET:DevSecretKeyForSMPLite2026x86LocalOnly!!}` — fallback is in source |
| Hardcoded license secret | `LICENSE_SIGNING_SECRET: 'smp_lite_prod_secret_key_2024'` in `main.cjs` |
| SSL keystore in repo | `mystocky.p12` (PKCS12 keystore) in both `src/main/resources/` and `bin/src/main/resources/` |

### 6.4 Version Mismatch

The Angular `environment.prod.ts` hardcodes `127.0.0.1:8080/api`, while the `local-config.service.ts` also defaults to `127.0.0.1:<port>/api`. This is consistent with the Electron backend config but means:
- If the backend falls back to port 8081 (because 8080 is busy), the Angular frontend won't discover it automatically — the `electronAPI.getBackendPort()` IPC is used but only works in Electron (not in browser dev mode).

### 6.5 No CI/CD Configuration

No `.github/workflows`, no `Jenkinsfile`, no `.gitlab-ci.yml`. The build is entirely manual (`npm run desktop:pack`).

---

## 7. Risks

| Risk | Severity | Description |
|------|----------|-------------|
| **Health check never completes** | **HIGH** | Electron's `waitForBackend` expects `state: "READY"` in /api/setup/status response, but the endpoint returns `setupRequired`, `completed`, `step`. The backend appears "not ready" forever → 120s timeout → BACKEND_FAILED. |
| **bin/ directory confusion** | **MEDIUM** | Stale MongoDB+SSL config could be accidentally used for development or reference. |
| **Version fragmentation** | **MEDIUM** | pom.xml (1.1.0) vs package.json (1.1.4) — automated sync exists but manual edits can diverge. |
| **License keys in git** | **HIGH** | Private RSA key for license signing is in the repository. Anyone with repo access can sign fake licenses. |
| **Obfuscation key in source** | **MEDIUM** | XOR seed hardcoded in ObfuscateKey.java — this is also used in the backend for license key validation and can be reverse-engineered. |
| **No build reproducibility** | **LOW** | No lock files for Maven dependencies (only pom.xml), JRE jlink output varies by JDK version. |
| **Fallback port discovery** | **LOW** | If port 8080 is busy, Electron falls back to 8081..8090, but the Angular frontend in Electron receives the port via IPC (`electronAPI.getBackendPort()`). In browser dev mode, port is always 8080. |
| **Unused profile flag** | **LOW** | `-Dspring.profiles.active=sqlite` does nothing — if a real SQLite configuration is added later, it could conflict. |

---

## 8. Recommendations

### 8.1 Immediate (bug fixes)

1. **Fix health check contract**: Either change `/api/setup/status` to return `{"state": "READY"}` or update `main.cjs` to check `setupRequired`/`completed` fields instead of `state`.
2. **Fix `smplite.db` detection**: Change Electron's DB file check from `smplite.db` to `smplite.mv.db` (or remove the check entirely since default `ddl-auto=update` works correctly).
3. **Remove or relocate `private.pem`**: Add `private.pem` to `.gitignore` and remove from git history.

### 8.2 Short-term (Phase 3.1 — Source of Truth consolidation)

4. **Delete `bin/` directory**: Remove the stale backend copy (after verifying no one depends on it).
5. **Remove `build/` artifacts**: Delete `CV_Sghaier_Chahir.pdf.pdf`, `recu-*.xlsx` from `build/` directory.
6. **Remove build logs**: Delete `build*.log` from `MyStocky_backend/`.
7. **Consolidate version management**: Make `pom.xml` the single version source. Remove hardcoded versions from `gen-nsh.js` and installer.nsh LangStrings (use NSIS `!define VERSION` passed by electron-builder).
8. **Deprecate obsolete scripts**: Remove `gen-nsh.js`, `fix-nsh-arabic.js`, `fix-nsh-newlines.js` or move to an `archive/` directory.
9. **Fix launcher scripts**: Update `run-backend.ps1` and `run-backend.bat` to use current JAR name and port 8080 (not 8443), or remove them if Electron is the only supported launcher.

### 8.3 Medium-term (Phase 3.2 — Configuration hardening)

10. **Rename `sqlite` profile**: Change `-Dspring.profiles.active=sqlite` to `-Dspring.profiles.active=h2` to match actual database, or remove the flag entirely.
11. **Remove dead CORS property**: Delete `app.cors.allowed-origin-patterns` from `application.properties` since it's overridden by Java code.
12. **Add CI/CD workflow**: GitHub Actions for automated build + test on push.
13. **Replace static obfuscation key**: Generate XOR seed at build time, embed via environment variable.
14. **Add `.gitignore` entries**: `dependency-reduced-pom.xml`, `build*.log`, `*.blockmap`, `builder-effective-config.yaml`.

### 8.4 Long-term (Phase 3.3 — Architecture evolution)

15. **Replace H2 with embedded SQLite**: Add Xerial JDBC + sqlite profile for true single-file database.
16. **Signed updates**: Configure electron-updater with GitHub Releases or S3 for automatic updates.
17. **Native launcher**: Replace batch/PowerShell watchdog with a compiled Go or Rust binary for reliable process management.
18. **Electron sandbox review**: Currently `webSecurity: false` and `sandbox: true` — verify this combination is correct for the app's needs.
19. **SQLite migration**: If Phase 2A removed MongoDB completely, consider removing the `mysql` profile from `application.properties` to reduce configuration surface.

---

## Appendix A: Archived Scripts Inventory

| Script | Status | Replacement |
|--------|--------|-------------|
| `scripts/gen-nsh.js` | DEPRECATED | `build/installer.nsh` (hand-maintained) |
| `scripts/fix-nsh-arabic.js` | DEPRECATED | Correct Arabic already in NSH |
| `scripts/fix-nsh-newlines.js` | SUPERSEDED | Fix already applied |
| `scripts/architecture-guard.ps1` | ACTIVE | Frontend architecture enforcer |
| `scripts/trace.js` | ACTIVE | — |
| `scripts/test-strings.js` | ACTIVE | — |
| `scripts/verify-output.js` | ACTIVE | — |

## Appendix B: Electron Builder Effective Config (Expected)

- App ID: `com.digilution.smpl`
- Compression: `maximum`
- ASAR: `true`
- NSIS oneClick: `false` (custom wizard)
- Allow elevation: `true`
- deleteAppDataOnUninstall: `false` (custom NSIS handles data)
- runAfterFinish: `true`
- Installer languages: fr_FR, en_US, ar_SA
- Extra resources: `backend.jar`, `jre/**`
- Win target: NSIS
- Artifact name: `SMPL-Setup-${version}.exe`

## Appendix C: Startup State Machine

```
BOOTING ─► STARTING_BACKEND ─► BACKEND_READY ─► (app functional)
                │                      │
                │                      ├── replayEngine.startReplay()
                │                      └── autoUpdater.checkForUpdates()
                │
                └► BACKEND_FAILED ─► (error UI, user can retry)
```

The `startupPhase` is broadcast to the Angular renderer via IPC `startup-phase` event and queried via `get-startup-state`.
