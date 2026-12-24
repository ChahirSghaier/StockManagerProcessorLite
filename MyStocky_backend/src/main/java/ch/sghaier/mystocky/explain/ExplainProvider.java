package ch.sghaier.mystocky.explain;

public interface ExplainProvider {
    boolean supports(EntityType entityType);
    ExplainContext explain(String entityId);

    default ExplainContext explain(String entityId, DecisionContext ctx) {
        return explain(entityId);
    }
}
