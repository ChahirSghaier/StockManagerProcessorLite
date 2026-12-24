# Security Configuration Audit — SMP Lite

**Date:** 2026-07-09
**Scope:** Complete security model audit after Phase 3.3 SQLite migration freeze
**Method:** Static analysis of all backend, frontend, Electron, configuration, and build files
**Rule:** No architecture redesign — findings only, with severity and recommended action

---

## P0 — Critical (immediate action required)

### P0.1 Hardcoded JWT default secrets in source code

**Affected files:**
- `MyStocky_backend/src/main/resources/application.properties:39` — `jwt.secret=${JWT_SECRET:DevSecretKeyForSMPLite2026x86LocalOnly!!}`
- `MyStocky_backend/src/main/java/.../config/JwtTokenProvider.java:21` — `@Value("${jwt.secret:MyStockySecretKey2024MustBeAtLeast32CharactersLongForHS256}")`
- `MyStocky_backend/src/test/resources/application.properties:1` — `jwt.secret=test-secret-key-at-least-32-characters-long-for-testing-only`

**Issue:** Three different hardcoded fallback JWT signing secrets exist. The fallback in `JwtTokenProvider.java` (compiled into the JAR) differs from the one in `application.properties`. If `JWT_SECRET` env var is not set, the compiled default is used. Any attacker who extracts the JAR can sign arbitrary tokens.

**Recommended action:** Remove all hardcoded fallback secrets from source code. `JWT_SECRET` must be a required environment variable with no fallback in production builds. The test secret should be auto-generated per CI run or set in the test profile only.

### P0.2 Hardcoded default user passwords in seeders

**Affected files:**
- `MyStocky_backend/src/main/java/.../seeders/AdminSeeder.java:38,48` — `admin123`
- `MyStocky_backend/src/main/java/.../seeders/AgentSeeder.java:39,49` — `agent123`
- `MyStocky_backend/src/main/java/.../seeders/CashierSeeder.java:39,49` — `caissier123`

**Issue:** Three default user accounts with well-known hardcoded passwords. Passwords are logged in plaintext via `log.warn()` at startup. Gated by `@ConditionalOnProperty(name = "mystocky.seed.default-users", havingValue = "true")`, but if accidentally enabled in production, any attacker can authenticate.

**Recommended action:** Remove hardcoded passwords. Generate random passwords at seed time if the seeder is enabled, and print them to console once. Or gate the seeder behind a build-time profile that cannot be activated in production.

### P0.3 Electron: `webSecurity: false` disables same-origin policy

**Affected file:** `MyStocky/electron/main.cjs:390`

```js
webPreferences: {
  contextIsolation: true,
  nodeIntegration: false,
  sandbox: true,
  webSecurity: false,   // <-- P0
  preload: path.join(__dirname, 'preload.cjs'),
}
```

**Issue:** `webSecurity: false` disables the browser's same-origin policy, removing protection against XSS attacks. An XSS in the Angular renderer can read arbitrary resources, access localhost APIs, and communicate cross-origin.

**Recommended action:** Set `webSecurity: true`. If there is a specific reason for disabling it (e.g., file:// protocol loading), address that specifically with a targeted exception rather than globally disabling web security.

### P0.4 Electron: `allow-file-access-from-files` command-line switch

**Affected file:** `MyStocky/electron/main.cjs:128`

```js
app.commandLine.appendSwitch('allow-file-access-from-files');
```

**Issue:** Allows `file://` protocol pages to read other files on the filesystem. Combined with `webSecurity: false`, this exposes the local filesystem to any XSS.

**Recommended action:** Remove this flag. If the application needs to read local files, use the preload bridge with explicit IPC methods instead.

### P0.5 Electron: TLS certificate validation disabled in replay engine

**Affected file:** `MyStocky/electron/queue/replay-engine.cjs:11,45`

```js
{ rejectUnauthorized: false }
```

**Issue:** All HTTPS requests made by the offline queue replay engine bypass TLS certificate validation, making the connection vulnerable to man-in-the-middle attacks.

**Recommended action:** Remove `rejectUnauthorized: false`. If certificate validation is causing issues in development, handle it with proper certificate management rather than globally disabling validation.

### P0.6 Electron: Hardcoded license signing secret fallback

**Affected file:** `MyStocky/electron/main.cjs:291`

```js
LICENSE_SIGNING_SECRET: process.env.LICENSE_SIGNING_SECRET || 'smp_lite_prod_secret_key_2024'
```

**Issue:** A hardcoded license signing secret fallback is embedded in the Electron main process source code. This secret is extractable from the ASAR bundle. It can be used to forge license validation.

**Recommended action:** Remove the hardcoded fallback. Require `LICENSE_SIGNING_SECRET` environment variable. In Electron, set this at build time or via a secure configuration mechanism, not embedded in source.

---

## P1 — High (should be addressed before release)

### P1.1 No Content Security Policy (CSP)

**Affected files:**
- `MyStocky/src/index.html` — no CSP `<meta>` tag
- `MyStocky/electron/main.cjs:460` — custom `smp://` protocol handler sets no security headers
- `MyStocky/angular.json` — no CSP configuration

**Issue:** Zero CSP protection exists anywhere in the application. XSS vulnerabilities would be fully exploitable without CSP as a mitigation layer.

**Recommended action:** Add a strict CSP via `<meta http-equiv="Content-Security-Policy">` in `index.html`. For the Electron app, also set CSP headers in the `smp://` protocol handler response.

### P1.2 Electron: `shell.openExternal(url)` without URL validation

**Affected file:** `MyStocky/electron/main.cjs:399`

```js
win.webContents.setWindowOpenHandler(({ url }) => {
  shell.openExternal(url);
  return { action: 'deny' };
});
```

**Issue:** Any URL opened by the renderer (via `window.open` or `<a target="_blank">`) opens in the default system handler with zero validation. An XSS or injection could open dangerous protocol handlers (e.g., `file://`, custom URIs).

**Recommended action:** Validate the URL against an allowlist. Only allow `https://` URLs. Deny `file://`, `javascript:`, and custom protocol URIs.

### P1.3 Command injection risk in `execSync` with port interpolation

**Affected file:** `MyStocky/electron/main.cjs:90,120`

```js
execSync(`netstat -ano | findstr :${port}`, ...);
```

**Issue:** The `port` variable is interpolated directly into a shell command string. While ports are integers validated by `findAvailablePort`, this pattern creates a latent command injection path. If the port source is ever changed to accept user input, this becomes exploitable.

**Recommended action:** Use `child_process.execFile` with explicit arguments instead of `execSync` with shell string interpolation. Or use Node.js `net` module to check port availability programmatically.

### P1.4 No `SessionCreationPolicy.STATELESS` for JWT-based auth

**Affected file:** `MyStocky_backend/src/main/java/.../config/SecurityConfig.java`

**Issue:** The security configuration does not explicitly set `sessionManagement().sessionCreationPolicy(SessionCreationPolicy.STATELESS)`. This means Spring may create HTTP sessions alongside the JWT authentication. With JWT, sessions are unnecessary and may accumulate state.

**Recommended action:** Add `.sessionManagement().sessionCreationPolicy(SessionCreationPolicy.STATELESS)` to the SecurityFilterChain.

### P1.5 Actuator endpoints accessible to any authenticated user

**Affected file:** `MyStocky_backend/src/main/java/.../config/SecurityConfig.java`

**Issue:** Actuator endpoints (`/actuator/**`) are not explicitly matched in SecurityConfig. They fall through to `.anyRequest().authenticated()`, meaning any authenticated user (not just ADMIN) can access health, metrics, env, etc.

**Recommended action:** Add a rule `/api/admin/actuator/**` or restrict actuator paths to ADMIN role. Alternatively, disable sensitive actuator endpoints for production builds.

### P1.6 No rate limiting on `/api/auth/login`

**Issue:** The login endpoint has no rate limiting, brute-force protection, or account lockout mechanism. An attacker can attempt unlimited password guesses.

**Recommended action:** Add rate limiting (e.g., Spring `bucket4j` or a custom filter) on the login endpoint. Consider account lockout after N failed attempts.

### P1.7 Stale SSL artifacts in repository

**Affected files:**
- `MyStocky_backend/src/main/resources/mystocky.p12` — PKCS12 keystore file committed
- `MyStocky_backend/src/main/java/.../config/SslAutoConfig.java` — disabled SSL config class (no-op)

**Issue:** A keystore file (potentially containing private keys) is committed to the repository. `SslAutoConfig.java` is dead code that logs "SSL desactive" only.

**Recommended action:** Remove `mystocky.p12` from the repository (add to `.gitignore`). Verify it is not referenced anywhere. Remove `SslAutoConfig.java` since SSL is not part of the SMP Lite architecture.

### P1.8 License signing tools with private keys in repository

**Affected files:**
- `tools/smp-license-manager/private.pem` — private key file (in repo despite `.gitignore`)
- `tools/smp-license-manager/public.pem` — public key file
- `tools/smp-license-manager/generate-keys.ps1` — key generation script

**Issue:** The private key for license signing exists on disk and may be committed (`.gitignore` for it exists but the file is present). If this private key is exposed, license validation is completely compromised.

**Recommended action:** Ensure `private.pem` is in `.gitignore` AND deleted from disk after use. The license tool should generate keys at build time, not store them in the repo.

### P1.9 `/api/ocr/**` security route for a removed feature

**Affected file:** `MyStocky_backend/src/main/java/.../config/SecurityConfig.java:45`

```java
.requestMatchers("/api/ocr/**").hasAnyRole("AGENT", "ADMIN")
```

**Issue:** The OCR endpoint mapping exists in the security configuration for a feature that has been removed (OCR/Tesseract). This is a dead security rule that may grant unintended access if the endpoint path is ever reused.

**Recommended action:** Remove the `/api/ocr/**` route from SecurityConfig. OCR as a feature has been replaced by score-only trusted-by-admin flow.

### P1.10 Unused dependencies with known CVEs

**Affected file:** `MyStocky_backend/pom.xml`

- `org.apache.pdfbox:pdfbox:3.0.1` — CVE-2024-26308 (DoS). Used only in test code (`PdfExportGeneratorTest.java`); not used in production code.
- `org.apache.poi:poi-ooxml:5.2.5` — multiple CVEs. Used for Excel export in production.
- `org.apache.commons:commons-lang3:3.18.0` — zero usage in source code
- `org.apache.commons:commons-text:1.10.0` — zero usage in source code

**Recommended action:** Update pdfbox to 3.0.3+, poi-ooxml to 5.4.0+. Remove commons-lang3 and commons-text. Consider replacing pdfbox with iText-only test approach since pdfbox is test-only.

---

## P2 — Medium (should be addressed)

### P2.1 Legacy OCR configuration in application.properties

**Affected file:** `MyStocky_backend/src/main/resources/application.properties:5-6`

```properties
# ocr: (commented)
# tessdata-path= /app/tessdata (commented)
```

**Issue:** Commented-out OCR configuration remains in the main application properties file. This is noise and could mislead future developers into thinking OCR is configured.

**Recommended action:** Remove the commented-out OCR configuration lines.

### P2.2 Hardcoded developer machine paths in build scripts

**Affected files:**
- `MyStocky/scripts/trace.js:2` — `D:\\DigilutionProjects\\SMP Lite\\MyStocky\\build\\installer.nsh`
- `MyStocky/scripts/verify-output.js:2` — same path

**Issue:** Build scripts reference absolute paths specific to the developer's machine. These would fail in any other environment.

**Recommended action:** Convert to relative paths. These scripts appear to be build-time only, but absolute paths prevent anyone else from running them.

### P2.3 `@EnableMethodSecurity` not explicitly configured

**Affected file:** `MyStocky_backend/src/main/java/.../config/SecurityConfig.java`

**Issue:** `@PreAuthorize` annotations work via Spring Boot's auto-configuration default, but `@EnableMethodSecurity` or `@EnableGlobalMethodSecurity` is not explicitly declared in SecurityConfig. This means method-security behavior depends on auto-configuration defaults that could change across Spring Boot versions.

**Recommended action:** Explicitly add `@EnableMethodSecurity` to the SecurityConfig class.

### P2.4 No `AuthenticationEntryPoint` or `AccessDeniedHandler` customization

**Affected file:** `MyStocky_backend/src/main/java/.../config/SecurityConfig.java`

**Issue:** The security configuration relies on Spring Security defaults for authentication failures (401) and access-denied (403). No custom error handling is configured, meaning default HTML error pages or basic-auth prompts may be returned instead of JSON.

**Recommended action:** While the frontend handles HTTP error codes, consider adding custom `AuthenticationEntryPoint` and `AccessDeniedHandler` to ensure consistent JSON error responses.

### P2.5 Stale MongoDB backup / migration files

**Affected files:**
- `MyStocky_backend/src/main/resources/db/migration/V1__Remove_Purchase_Invoices_Rollback.js` — MongoDB migration script
- `MyStocky_backend/pom.xml.backup.phase-a` — old POM with MongoDB and OCR dependencies

**Issue:** These files reference the old MongoDB architecture and should not exist in the frozen codebase. They are stale artifacts.

**Recommended action:** Remove these files. The MongoDB→JPA migration is complete.

### P2.6 Stale `@Disabled` MongoDB test references

**Affected files:**
- `MyStocky_backend/src/test/java/.../PurchaseToSaleIntegrationTest.java:39`
- `MyStocky_backend/src/test/java/.../PosEndToEndTest.java:55`
- `MyStocky_backend/src/test/java/.../FactureSaleStockFlowIntegrationTest.java:43`

Each has `@Disabled("Mongo FactureRepository removed -- use JPA")`.

**Issue:** Three integration tests are permanently disabled due to the MongoDB removal. They either need to be rewritten for JPA or removed.

**Recommended action:** Rewrite or remove these tests. Permanently disabled tests become dead code.

### P2.7 MongoDB i18n translation strings still in frontend

**Affected files:**
- `MyStocky/src/assets/i18n/ar.json:3792`
- `MyStocky/src/assets/i18n/en.json:3792`
- `MyStocky/src/assets/i18n/fr.json:3801`

All contain "MongoDB connectivity" or "Connectivite MongoDB".

**Issue:** Frontend i18n strings reference the removed MongoDB feature. These may surface in the UI if the corresponding component is ever triggered.

**Recommended action:** Remove these i18n entries and any UI components that reference them.

---

## P3 — Low (informational, monitor)

### P3.1 Empty datasource credentials for SQLite

**Affected files:**
- `MyStocky_backend/src/main/resources/application.properties:27-28`
- `MyStocky_backend/src/test/resources/application-sqlite-validate.properties:4-5`

**Issue:** `spring.datasource.username` and `spring.datasource.password` are empty. This is standard for SQLite (which does not support authentication) and is acceptable. The database file itself should be protected by filesystem permissions.

**Accepted risk:** This is inherent to SQLite's architecture. File-level protection is the responsibility of the Operating System / Electron packaging.

### P3.2 Legacy `MovementType` enum values retained for backward compatibility

**Affected file:** `MyStocky_backend/src/main/java/.../entities/stock/MovementType.java:9`

**Issue:** Legacy MongoDB-era movement type values are retained for backward compatibility when reading old audit records. These are read-only values.

**Accepted risk:** Required for migration compatibility. Can be removed when old audit data is migrated or expired.

### P3.3 `LocationMergeMigrationService.java` — stale migration service

**Affected file:** `MyStocky_backend/src/main/java/.../services/LocationMergeMigrationService.java`

**Issue:** A migration-dedicated service class is still present in production code. If the migration is complete, this class should be removed.

**Recommended action:** Verify whether this migration is complete. If so, remove the service class.

### P3.4 Angular `@vitejs/plugin-basic-ssl` dev dependency

**Affected file:** `MyStocky/package-lock.json` (referenced in lock file)

**Issue:** The Vite SSL plugin exists as a dependency (likely dev-only). If not actively used for development HTTPS, it adds unnecessary dependency weight.

**Recommended action:** Verify usage. If unused, remove.

### P3.5 Log files containing developer machine usernames checked into repo

**Affected files:**
- `MyStocky_backend/logs/mystocky.log`
- `logs/mystocky.log`
- `MyStocky/backend-test*.log`

**Issue:** Multiple log files contain `started by DELL in D:\DigilutionProjects\...`. These logs should not be committed to the repository.

**Recommended action:** Add `**/logs/` and `*.log` to `.gitignore`. Remove existing log files from the repository.

---

## Frozen Security Invariants

The following security properties are accepted as frozen for the current architecture (Phase 3.3) and should not be changed without a concrete production requirement:

| Property | Rationale |
|----------|-----------|
| **CSRF disabled** | JWT-based stateless API does not need CSRF protection. Tokens are not stored in cookies. |
| **CORS open to localhost, 127.0.0.1, smp://** | Desktop app communicates only with local backend. No cross-origin exposure. |
| **SQLite has no authentication** | SQLite does not support authentication. File-level protection is sufficient for a single-user desktop app. |
| **HTTP, not HTTPS, for local API** | Backend and frontend communicate over localhost only. HTTPS with self-signed certificates adds complexity without meaningful benefit for local-only IPC. |
| **JWT with 24-hour expiration** | Desktop app sessions last for the workday. Short expiry would degrade UX without proportional security gain on a local-only system. |
| **Three-role model (ADMIN/AGENT/CAISSIER)** | Matches business hierarchy. No additional roles needed. |
| **BCrypt password encoding** | Industry standard for password hashing. |
| **`contextIsolation: true`, `nodeIntegration: false`, `sandbox: true`** | These three Electron flags correctly isolate the renderer from Node.js. They remain frozen. |
| **IPC via `contextBridge` only** | The preload script only exposes specific IPC methods. No arbitrary `ipcRenderer` exposure. |

---

## Summary

| Severity | Count | Key Areas |
|----------|-------|-----------|
| **P0** (Critical) | 6 | JWT secrets, seeder passwords, Electron `webSecurity: false`, file access flag, TLS bypass, license secret |
| **P1** (High) | 10 | CSP, URL validation, command injection, stateless session, actuator access, rate limiting, SSL artifacts, license keys, OCR dead route, vulnerable dependencies |
| **P2** (Medium) | 7 | Legacy config, hardcoded paths, method security, error handling, stale migration files, disabled tests, i18n references |
| **P3** (Low) | 5 | SQLite auth model, legacy enum, stale service, SSL dev dep, log files in repo |

**Total findings: 28**
