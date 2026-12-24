package ch.sghaier.mystocky.api;

public enum IntentType {

    /**
     * Endpoint that creates, updates, or deletes state.
     * Typically POST, PUT, PATCH, DELETE.
     */
    MUTATION,

    /**
     * Endpoint that returns structured data (lists, detail, searches).
     * Typically GET.
     */
    PROJECTION,

    /**
     * Endpoint that retrieves a single entity by identifier.
     * Typically GET /{id}.
     */
    LOOKUP,

    /**
     * Endpoint that generates an export file (PDF, CSV, XLSX).
     */
    EXPORT,

    /**
     * Endpoint for system configuration, seeding, health checks.
     */
    ADMIN,

    /**
     * Endpoint for internal/system monitoring, health, status.
     */
    SYSTEM
}
