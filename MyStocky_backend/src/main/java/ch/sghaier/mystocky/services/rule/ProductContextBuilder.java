package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.*;
import lombok.Getter;

import java.time.Instant;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;

@Getter
public class ProductContextBuilder {

    private final ProductUnitHierarchyResponse hierarchy;
    private final RuleOverlayContext context;
    private final String productId;

    private final UnitPhase unitPhase = new UnitPhase();
    private final StockPhase stockPhase = new StockPhase();
    private final PricingPhase pricingPhase = new PricingPhase();
    private final DiscountPhase discountPhase = new DiscountPhase();

    private final List<PipelineSnapshot> snapshots = new ArrayList<>();
    private final List<PipelineTrace> traces = new ArrayList<>();

    public ProductContextBuilder(ProductUnitHierarchyResponse hierarchy, RuleOverlayContext context) {
        this(hierarchy, context, null);
    }

    public ProductContextBuilder(ProductUnitHierarchyResponse hierarchy, RuleOverlayContext context, String productId) {
        this.hierarchy = hierarchy;
        this.context = context;
        this.productId = productId;
    }

    public UnitPhaseWriter unit() { return unitPhase; }
    public StockPhaseWriter stock() { return stockPhase; }
    public PricingPhaseWriter pricing() { return pricingPhase; }
    public DiscountPhaseWriter discount() { return discountPhase; }

    public void snapshot(int step, String phase) {
        snapshots.add(new PipelineSnapshot(step, phase, build(), Instant.now()));
    }

    public void trace(String source, String message) {
        int step = traces.size() + 1;
        String phase = switch (step) {
            case 1 -> "UnitOverlay";
            case 2 -> "StockOverlay";
            case 3 -> "PricingOverlay";
            case 4 -> "DiscountOverlay";
            default -> "Unknown";
        };
        traces.add(new PipelineTrace(step, phase, source, message, Instant.now()));
    }

    public void trace(int step, String phase, String source, String message) {
        traces.add(new PipelineTrace(step, phase, source, message, Instant.now()));
    }

    public List<PipelineSnapshot> getSnapshots() {
        return Collections.unmodifiableList(snapshots);
    }

    public List<PipelineTrace> getTraces() {
        return Collections.unmodifiableList(traces);
    }

    public ProductContext build() {
        return new ProductContext(hierarchy, unitPhase.getRules(), pricingPhase.getRules(), discountPhase.getRules(), stockPhase.getRules());
    }

    private static class UnitPhase implements UnitPhaseWriter {
        private EffectiveUnitRules rules;
        @Override public EffectiveUnitRules getRules() { return rules; }
        @Override public void setRules(EffectiveUnitRules rules) { this.rules = rules; }
    }

    private static class StockPhase implements StockPhaseWriter {
        private StockRules rules;
        @Override public StockRules getRules() { return rules; }
        @Override public void setRules(StockRules rules) { this.rules = rules; }
    }

    private static class PricingPhase implements PricingPhaseWriter {
        private PricingRules rules;
        @Override public PricingRules getRules() { return rules; }
        @Override public void setRules(PricingRules rules) { this.rules = rules; }
    }

    private static class DiscountPhase implements DiscountPhaseWriter {
        private DiscountRules rules;
        @Override public DiscountRules getRules() { return rules; }
        @Override public void setRules(DiscountRules rules) { this.rules = rules; }
    }
}
