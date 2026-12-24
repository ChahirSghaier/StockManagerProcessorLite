package ch.sghaier.mystocky.entities.config;

public enum SetupStep {
    PENDING,
    COMPANY,
    ADMIN,
    LOCATION,
    BUSINESS,
    OPERATIONS,
    PRINTER,
    LICENSE,
    DONE;

    /** LICENSE is retained only so older persisted setup rows can be read. */
    public boolean isTerminal() {
        return this == LICENSE || this == DONE;
    }

    public SetupStep next() {
        return switch (this) {
            case PENDING -> COMPANY;
            case COMPANY -> ADMIN;
            case ADMIN -> LOCATION;
            case LOCATION -> BUSINESS;
            case BUSINESS -> OPERATIONS;
            case OPERATIONS -> PRINTER;
            case PRINTER, LICENSE -> DONE;
            case DONE -> DONE;
        };
    }
}
