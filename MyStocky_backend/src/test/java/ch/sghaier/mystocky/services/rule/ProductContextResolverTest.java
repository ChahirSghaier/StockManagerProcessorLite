package ch.sghaier.mystocky.services.rule;

import ch.sghaier.mystocky.dto.produit.ProductUnitHierarchyResponse;
import ch.sghaier.mystocky.dto.rule.ClientProfile;
import ch.sghaier.mystocky.dto.rule.EffectiveUnitRules;
import ch.sghaier.mystocky.services.IProduitService;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.util.List;
import java.util.Map;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.Mockito.when;

@ExtendWith(MockitoExtension.class)
@DisplayName("ProductContextResolver â€” Point d'entree unique UI")
class ProductContextResolverTest {

    @Mock
    private IProduitService produitService;

    @Mock
    private ClientProfileResolver clientProfileResolver;

    @Mock
    private JpaInvoiceLineRepository lineRepo;

    private ProductContextResolver resolver;

    private ProductUnitHierarchyResponse baseHierarchy;

    @BeforeEach
    void setUp() {
        resolver = new ProductContextResolver(
                produitService,
                new DefaultUnitOverlay(new RuleOverlayServiceImpl()),
                new DefaultPricingOverlay(),
                new DefaultDiscountOverlay(),
                new DefaultStockOverlay(new DefaultReservationService(lineRepo)),
                new ChannelProfileResolver(),
                clientProfileResolver
        );
        baseHierarchy = ProductUnitHierarchyResponse.builder()
                .baseUnit("piece")
                .availableUnits(List.of("piece", "carton", "palette"))
                .salesAllowedUnits(List.of("piece", "carton", "palette"))
                .defaultSaleUnit("carton")
                .build();
    }

    @Nested
    @DisplayName("Resolution sans contexte")
    class NoContext {

        @Test
        @DisplayName("Retourne les regles produit brutes")
        void baseResolution() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);

            EffectiveUnitRules result = resolver.resolve("prod-1");

            assertEquals(List.of("piece", "carton", "palette"), result.allowedUnits());
            assertEquals("carton", result.defaultUnit());
            assertFalse(result.lockedUnit());
            assertFalse(result.stockLimitedMode());
        }
    }

    @Nested
    @DisplayName("Resolution avec canal POS")
    class PosChannel {

        @Test
        @DisplayName("POS â†’ changement d'unité autorisé")
        void posAllowsUnitSelection() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);

            EffectiveUnitRules result = resolver.resolve("prod-1", null, "POS", null);

            assertFalse(result.lockedUnit());
            assertEquals("carton", result.defaultUnit());
            assertEquals(List.of("piece", "carton", "palette"), result.allowedUnits());
        }

        @Test
        @DisplayName("Le verrouillage client reste applicable sur le canal POS")
        void clientLockStillAppliesOnPos() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);
            when(clientProfileResolver.resolve("CL-LOCKED"))
                    .thenReturn(new ClientProfile("CL-LOCKED", List.of("piece", "carton"), "piece", true));

            EffectiveUnitRules result = resolver.resolve("prod-1", "CL-LOCKED", "POS", null);

            assertTrue(result.lockedUnit());
            assertEquals("piece", result.defaultUnit());
        }
    }

    @Test
    @DisplayName("Une unité sans tarif exact ne reçoit pas le tarif d'une autre unité")
    void missingDefaultUnitPriceDoesNotReuseAnotherUnitPrice() {
        ProductUnitHierarchyResponse hierarchy = ProductUnitHierarchyResponse.builder()
                .baseUnit("piece")
                .availableUnits(List.of("piece", "carton"))
                .salesAllowedUnits(List.of("piece", "carton"))
                .defaultSaleUnit("piece")
                .salePrices(Map.of("carton", java.math.BigDecimal.valueOf(25)))
                .build();
        when(produitService.getUnitHierarchy("prod-1")).thenReturn(hierarchy);

        var context = resolver.resolveFull("prod-1", null, "POS", null);

        assertNull(context.pricingRules().unitPrice());
        assertEquals("piece", context.pricingRules().defaultUnit());
    }

    @Nested
    @DisplayName("Resolution avec overlay client")
    class ClientOverlay {

        @Test
        @DisplayName("Client restreint les unites autorisees")
        void clientRestrictsUnits() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);
            when(clientProfileResolver.resolve("CL-001"))
                    .thenReturn(new ClientProfile("CL-001", List.of("piece"), "piece", false));

            EffectiveUnitRules result = resolver.resolve("prod-1", "CL-001", null, null);

            assertEquals(List.of("piece"), result.allowedUnits());
            assertEquals("piece", result.defaultUnit());
        }

        @Test
        @DisplayName("Client defaultUnit ignore si non autorise â†’ fallback")
        void clientDefaultUnitFallback() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);
            when(clientProfileResolver.resolve("CL-001"))
                    .thenReturn(new ClientProfile("CL-001", List.of("piece"), "carton", false));

            EffectiveUnitRules result = resolver.resolve("prod-1", "CL-001", null, null);

            assertEquals("piece", result.defaultUnit());
        }
    }

    @Nested
    @DisplayName("Resolution combinee client + canal + stock")
    class Combined {

        @Test
        @DisplayName("Client + POS + stock combinent leurs restrictions")
        void fullPipeline() {
            when(produitService.getUnitHierarchy("prod-1")).thenReturn(baseHierarchy);
            when(clientProfileResolver.resolve("CL-001"))
                    .thenReturn(new ClientProfile("CL-001", List.of("piece", "carton"), null, false));

            EffectiveUnitRules result = resolver.resolve(
                    "prod-1", "CL-001", "POS",
                    Map.of("piece", 5, "carton", 0, "palette", 0)
            );

            assertEquals(List.of("piece"), result.allowedUnits());
            assertEquals("piece", result.defaultUnit());
            assertFalse(result.lockedUnit());
            assertTrue(result.stockLimitedMode());
        }
    }
}
