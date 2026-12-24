package ch.sghaier.mystocky.inventory.internal;

public record ActivationResult(
    boolean success,
    WritePathCategory category,
    CategoryActivationState previousState,
    CategoryActivationState newState,
    String reason
) {
    public static ActivationResult ok(WritePathCategory category, CategoryActivationState prev, CategoryActivationState next, String reason) {
        return new ActivationResult(true, category, prev, next, reason);
    }

    public static ActivationResult fail(WritePathCategory category, CategoryActivationState current, String reason) {
        return new ActivationResult(false, category, current, current, reason);
    }
}
