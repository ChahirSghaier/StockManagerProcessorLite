package ch.sghaier.mystocky.entities.users;

public enum Gender {
    MASCULIN("Homme"),
    FEMININ("Femme");

    private final String label;
    Gender(String label) { this.label = label; }
    public String getLabel() { return label; }
}
