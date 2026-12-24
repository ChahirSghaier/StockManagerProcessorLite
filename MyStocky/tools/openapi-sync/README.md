# OpenAPI Sync Pipeline

Source of truth: **Java backend** → Generated TypeScript enums + DTOs

## Scripts

| Script | Purpose |
|---|---|
| `generate-enums.ts` | Reads Java enum source files → generates `_generated.ts` files |
| `verify-enums.ts` | Compares generated enums with current TS enums, reports diffs |
| `verify-dtos.ts` | Compares Java DTO fields with TS interfaces |

## Usage

```bash
# Generate all TS enums from Java source
npx tsx tools/openapi-sync/generate-enums.ts

# Verify enums match
npx tsx tools/openapi-sync/verify-enums.ts

# Verify DTO fields match
npx tsx tools/openapi-sync/verify-dtos.ts
```

## Pipeline (CI)

```
Java source
    ↓
generate-enums.ts
    ↓
verify-enums.ts (fails if mismatch)
    ↓
verify-dtos.ts (fails if mismatch)
    ↓
endpoint:audit
    ↓
arch:check
```
