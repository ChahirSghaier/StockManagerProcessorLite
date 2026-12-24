# SQLite Schema and Version Contract

`src/main/resources/schema.sql` is a bootstrap SQL resource used by migrations V2 and V3. It is not, by itself, a complete database at the latest schema version and must never be stamped with `LATEST_SCHEMA_VERSION` directly.

`MigrationRunner` and the versioned JDBC migrations under `ch.sghaier.mystocky.services.database` are the sole authority for creating and upgrading a usable SQLite database. A freshly generated unversioned bootstrap is V0; the packaged seed may start at V0 or V3. The application must apply every migration after the recorded starting version and validate the V39 structural contract before becoming ready.

The pre-release V39 contract includes its required tables, columns, unique indexes, triggers, foreign keys, and the nullability/default metadata of `agent_daily_sessions.refund_count`. The release preflight runs `ReleaseSeedSchemaQualificationTest` on a temporary copy of the packaged seed and compares its final structure with a fresh V0 database and V12/V36 upgrades.

There are no deployed customer databases to support for V1.00. V0 is the supported fresh bootstrap; V3, V12, and V36 paths remain explicit migration regression fixtures, not claims about customer deployment history. Databases newer than the application target are rejected by `MigrationRunner`.

Spring SQL initialization is disabled for the desktop runtime. Flyway-style resource scripts are not used in the offline desktop packaging path.
