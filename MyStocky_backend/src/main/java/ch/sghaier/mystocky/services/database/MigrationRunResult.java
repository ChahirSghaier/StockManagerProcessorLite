package ch.sghaier.mystocky.services.database;

import java.util.List;

public record MigrationRunResult(
        boolean sqlite,
        int initialVersion,
        int finalVersion,
        List<Integer> appliedVersions
) {

    public boolean migrationPerformed() {
        return !appliedVersions.isEmpty();
    }
}
