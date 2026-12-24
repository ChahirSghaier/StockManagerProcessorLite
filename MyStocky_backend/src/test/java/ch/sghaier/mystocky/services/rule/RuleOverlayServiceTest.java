package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.dto.rule.RuleOverlayContext;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;

@DisplayName("RuleOverlayService — Resolution des regles contextuelles")
class RuleOverlayServiceTest {

    private RuleOverlayServiceImpl service;

    private ProductUnitHierarchyResponse.ProductUnitHierarchyResponseBuilder baseHierarchy;

    @BeforeEach
    void setUp() {
        service = new RuleOverlayServiceImpl();
        baseHierarchy = ProductUnitHierarchyResponse.builder()
                .baseUnit("piece")
                .availableUnits(List.of("piece", "carton", "palette"))
                .salesAllowedUnits(List.of("piece", "carton", "palette"))
                .defaultSaleUnit("carton");
    }

    @Nested
    @DisplayName("Cas nominal — sans overlay")
    class NoOverlay {

        @Test
        @DisplayName("Retourne salesAllowedUnits et defaultSaleUnit inchanges")
        void baseCase() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder().build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertTrue(result.allowedUnits().containsAll(List.of("piece", "carton", "palette")));
            assertEquals("carton", result.defaultUnit());
            assertFalse(result.stockLimitedMode());
        }
    }

    @Nested
    @DisplayName("Client overlay — restrictions")
    class ClientOverlay {

        @Test
        @DisplayName("Intersection client + produit reduit les unites autorisees")
        void clientRestrictsUnits() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .clientId("CL-001")
                    .clientRestrictedUnits(List.of("piece"))
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals(List.of("piece"), result.allowedUnits());
        }

        @Test
        @DisplayName("Client defaultUnit remplace defaultSaleUnit si autorise")
        void clientForcesDefaultUnit() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .clientId("CL-001")
                    .clientRestrictedUnits(List.of("piece", "carton"))
                    .clientDefaultUnit("piece")
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals("piece", result.defaultUnit());
        }

        @Test
        @DisplayName("Client defaultUnit ignore si non autorise — fallback vers produit")
        void clientDefaultUnitIgnoredWhenNotAllowed() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .clientId("CL-001")
                    .clientRestrictedUnits(List.of("piece"))
                    .clientDefaultUnit("palette")
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals("piece", result.defaultUnit());
        }
    }

    @Nested
    @DisplayName("Channel overlay — restrictions par canal")
    class ChannelOverlay {

        @Test
        @DisplayName("Channel allowedUnits filtre les unites")
        void channelRestrictsUnits() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .channel("POS")
                    .channelAllowedUnits(List.of("carton", "palette"))
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals(List.of("carton", "palette"), result.allowedUnits());
        }

        @Test
        @DisplayName("Client + channel combinent leurs restrictions")
        void clientAndChannelCombine() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .clientId("CL-001")
                    .clientRestrictedUnits(List.of("piece", "carton"))
                    .channel("WEB")
                    .channelAllowedUnits(List.of("carton", "palette"))
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals(List.of("carton"), result.allowedUnits());
        }
    }

    @Nested
    @DisplayName("Default unit — resolution chain")
    class DefaultUnitResolution {

        @Test
        @DisplayName("Priorite : client > channel > produit > first allowed")
        void priorityChain() {
            var hierarchy = baseHierarchy
                    .defaultSaleUnit("carton")
                    .build();
            var ctx = RuleOverlayContext.builder()
                    .clientDefaultUnit("palette")
                    .channelDefaultUnit("piece")
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals("palette", result.defaultUnit());
        }

        @Test
        @DisplayName("Channel defaultUnit pris si client absent")
        void channelDefaultWhenNoClient() {
            var hierarchy = baseHierarchy
                    .defaultSaleUnit("carton")
                    .build();
            var ctx = RuleOverlayContext.builder()
                    .channelDefaultUnit("piece")
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals("piece", result.defaultUnit());
        }

        @Test
        @DisplayName("Fallback au premier allowed si aucun default valide")
        void fallbackToFirstAllowed() {
            var hierarchy = baseHierarchy
                    .defaultSaleUnit("carton")
                    .salesAllowedUnits(List.of("piece"))
                    .build();
            var ctx = RuleOverlayContext.builder()
                    .clientDefaultUnit("palette")
                    .channelDefaultUnit("palette")
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals("piece", result.defaultUnit());
        }
    }

    @Nested
    @DisplayName("Stock overlay — filtre par disponibilite")
    class StockOverlay {

        @Test
        @DisplayName("Retire les unites sans stock")
        void removesOutOfStockUnits() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .stockByUnit(Map.of("piece", 10, "carton", 0, "palette", 2))
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertTrue(result.allowedUnits().contains("piece"));
            assertTrue(result.allowedUnits().contains("palette"));
            assertFalse(result.allowedUnits().contains("carton"));
            assertTrue(result.stockLimitedMode());
        }

        @Test
        @DisplayName("Ne change rien si tout est en stock")
        void allInStock() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .stockByUnit(Map.of("piece", 5, "carton", 3, "palette", 1))
                    .build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals(3, result.allowedUnits().size());
            assertFalse(result.stockLimitedMode());
        }

        @Test
        @DisplayName("stockLimitedMode false si pas de stockByUnit")
        void noStockData() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder().build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertFalse(result.stockLimitedMode());
        }
    }

    @Nested
    @DisplayName("Cas limites")
    class EdgeCases {

        @Test
        @DisplayName("Intersection vide → IllegalStateException")
        void emptyIntersection() {
            var hierarchy = baseHierarchy.build();
            var ctx = RuleOverlayContext.builder()
                    .clientRestrictedUnits(List.of("kg"))
                    .build();

            assertThrows(IllegalStateException.class, () -> service.resolve(hierarchy, ctx));
        }

        @Test
        @DisplayName("salesAllowedUnits null → fallback availableUnits")
        void nullSalesAllowedFallback() {
            var hierarchy = baseHierarchy
                    .salesAllowedUnits(null)
                    .build();
            var ctx = RuleOverlayContext.builder().build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertTrue(result.allowedUnits().containsAll(List.of("piece", "carton", "palette")));
        }

        @Test
        @DisplayName("Tout null → baseUnit only")
        void minimalHierarchy() {
            var hierarchy = ProductUnitHierarchyResponse.builder()
                    .baseUnit("piece")
                    .availableUnits(null)
                    .salesAllowedUnits(null)
                    .build();
            var ctx = RuleOverlayContext.builder().build();

            EffectiveUnitRules result = service.resolve(hierarchy, ctx);

            assertEquals(List.of("piece"), result.allowedUnits());
        }
    }
}
