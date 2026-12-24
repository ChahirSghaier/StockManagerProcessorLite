package ch.sghaier.mystocky.entities.users;

public enum UserRole {
    ADMIN("Administrateur"),
    AGENT("Agent");

    private final String label;
    UserRole(String label) { this.label = label; }
    public String getLabel() { return label; }
}
