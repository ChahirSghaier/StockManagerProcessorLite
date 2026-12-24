package ch.sghaier.mystocky.pricing.domain.tax;

import ch.sghaier.mystocky.fiscal.TaxDefinition;
import ch.sghaier.mystocky.fiscal.TaxProfile;
import ch.sghaier.mystocky.fiscal.TaxScope;
import ch.sghaier.mystocky.pricing.domain.Currency;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.domain.Money;
import ch.sghaier.mystocky.pricing.domain.MoneyCanonicalizer;
import ch.sghaier.mystocky.pricing.domain.PriceBasis;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;

import static org.junit.jupiter.api.Assertions.*;

class AuthoritativePurchaseTaxResolverTest {

    private final Currency tnd = new Currency("TND");
    private final MoneyCanonicalizer canonicalizer = new MoneyCanonicalizer(CurrencyScalePolicy.v1());
    private final AuthoritativePurchaseTaxResolver resolver = new AuthoritativePurchaseTaxResolver();

    private final LocalDate today = LocalDate.of(2026, 10, 9);

    private TaxDefinition taxPurchaseOnly;
    private TaxDefinition taxBoth;
    private TaxDefinition taxSalesOnly;
    private TaxDefinition taxInactive;
    private TaxDefinition taxExpired;
    private TaxDefinition taxFuture;
    private TaxProfile standardProfile;

    @BeforeEach
    void setUp() {
        taxPurchaseOnly = new TaxDefinition(
                "TVA_ACHAT_19",
                "TVA Achat 19%",
                new BigDecimal("0.190"),
                TaxScope.PURCHASE,
                false,
                true,
                LocalDate.of(2020, 1, 1),
                LocalDate.of(2030, 12, 31)
        );

        taxBoth = new TaxDefinition(
                "TVA_19",
                "TVA Standard 19%",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2020, 1, 1),
                null
        );

        taxSalesOnly = new TaxDefinition(
                "TVA_VENTE_19",
                "TVA Vente Seule 19%",
                new BigDecimal("0.190"),
                TaxScope.SALES,
                false,
                true,
                LocalDate.of(2020, 1, 1),
                null
        );

        taxInactive = new TaxDefinition(
                "TVA_INACTIVE",
                "TVA Inactive",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                false,
                LocalDate.of(2020, 1, 1),
                null
        );

        taxExpired = new TaxDefinition(
                "TVA_EXPIRED",
                "TVA Expirée",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2010, 1, 1),
                LocalDate.of(2020, 1, 1)
        );

        taxFuture = new TaxDefinition(
                "TVA_FUTURE",
                "TVA Future",
                new BigDecimal("0.190"),
                TaxScope.BOTH,
                false,
                true,
                LocalDate.of(2030, 1, 1),
                null
        );

        standardProfile = new TaxProfile(
                "TN_2026",
                "TN",
                LocalDate.of(2020, 1, 1),
                LocalDate.of(2030, 12, 31),
                "TVA_19",
                "TVA_19",
                List.of(taxPurchaseOnly, taxBoth, taxSalesOnly, taxInactive, taxExpired, taxFuture)
        );
    }

    @Test
    void p23a12_activeTaxCodeWithPurchaseScopeProjectsTtcWhilePreservingStoredHt() {
        ResolvedPurchaseTax resolved = resolver.resolve(standardProfile, "TVA_ACHAT_19", today);

        assertNotNull(resolved);
        assertEquals("TVA_ACHAT_19", resolved.taxCode());
        assertEquals(new BigDecimal("0.190"), resolved.rate());
        assertEquals(TaxScope.PURCHASE, resolved.scope());
        assertEquals("TN_2026", resolved.profileId());

        Money storedHt = new Money(new BigDecimal("10.000"), tnd, PriceBasis.HT);
        Money projectedTtc = resolver.projectAgentPurchaseTtc(storedHt, resolved, canonicalizer);

        // Verification of projected TTC
        assertEquals(new BigDecimal("11.900"), projectedTtc.amount());
        assertEquals(PriceBasis.TTC, projectedTtc.priceBasis());
        assertEquals(tnd, projectedTtc.currency());

        // Invariant: stored reference HT remains strictly untouched
        assertEquals(new BigDecimal("10.000"), storedHt.amount());
        assertEquals(PriceBasis.HT, storedHt.priceBasis());
    }

    @Test
    void p23a13_activeTaxCodeWithBothScopeProjectsTtcWhilePreservingStoredHt() {
        ResolvedPurchaseTax resolved = resolver.resolve(standardProfile, "TVA_19", today);

        assertNotNull(resolved);
        assertEquals("TVA_19", resolved.taxCode());
        assertEquals(new BigDecimal("0.190"), resolved.rate());
        assertEquals(TaxScope.BOTH, resolved.scope());

        Money storedHt = new Money(new BigDecimal("20.000"), tnd, PriceBasis.HT);
        Money projectedTtc = resolver.projectAgentPurchaseTtc(storedHt, resolved, canonicalizer);

        assertEquals(new BigDecimal("23.800"), projectedTtc.amount());
        assertEquals(PriceBasis.TTC, projectedTtc.priceBasis());

        // Stored HT intact
        assertEquals(new BigDecimal("20.000"), storedHt.amount());
        assertEquals(PriceBasis.HT, storedHt.priceBasis());
    }

    @Test
    void p23a14_absentInactiveUnknownOrIncompatibleScopeAreDeterministicallyRejectedWithoutFallback() {
        // 1. Absent / null taxCode
        TaxResolutionException exNull = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, null, today));
        assertTrue(exNull.getMessage().contains("obligatoire"));

        // 2. Blank taxCode
        TaxResolutionException exBlank = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "   ", today));
        assertTrue(exBlank.getMessage().contains("obligatoire"));

        // 3. Unknown taxCode (must not fallback to defaultSalesTax or defaultPurchaseTax)
        TaxResolutionException exUnknown = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "TAX_UNKNOWN_99", today));
        assertTrue(exUnknown.getMessage().contains("Code taxe inconnu"));

        // 4. Inactive taxCode
        TaxResolutionException exInactive = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "TVA_INACTIVE", today));
        assertTrue(exInactive.getMessage().contains("inactif"));

        // 5. Out-of-period / expired taxCode
        TaxResolutionException exExpired = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "TVA_EXPIRED", today));
        assertTrue(exExpired.getMessage().contains("non applicable"));

        // 6. Future taxCode
        TaxResolutionException exFuture = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "TVA_FUTURE", today));
        assertTrue(exFuture.getMessage().contains("non applicable"));

        // 7. Incompatible SALES scope for purchase
        TaxResolutionException exSales = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(standardProfile, "TVA_VENTE_19", today));
        assertTrue(exSales.getMessage().contains("Scope de taxe incompatible"));
    }

    @Test
    void p23a15_missingExpiredOrAmbiguousProfilesAreDeterministicallyRejected() {
        // 1. No candidate profiles
        TaxResolutionException exEmpty = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(List.of(), "TVA_19", today));
        assertTrue(exEmpty.getMessage().contains("Aucun profil fiscal candidat"));

        // 2. Null profile
        TaxResolutionException exNullProfile = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve((TaxProfile) null, "TVA_19", today));
        assertTrue(exNullProfile.getMessage().contains("Aucun profil fiscal"));

        // 3. Profile not effective at business date (expired profile)
        TaxProfile expiredProfile = new TaxProfile("TN_OLD", "TN",
                LocalDate.of(2000, 1, 1), LocalDate.of(2010, 1, 1),
                null, null, List.of(taxBoth));
        TaxResolutionException exExpiredProfile = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(expiredProfile, "TVA_19", today));
        assertTrue(exExpiredProfile.getMessage().contains("Aucun profil fiscal effectif"));

        // 4. Ambiguity: multiple effective profiles for the same business date
        TaxProfile profileA = new TaxProfile("TN_A", "TN",
                LocalDate.of(2020, 1, 1), LocalDate.of(2030, 12, 31),
                null, null, List.of(taxBoth));
        TaxProfile profileB = new TaxProfile("TN_B", "TN",
                LocalDate.of(2025, 1, 1), LocalDate.of(2028, 12, 31),
                null, null, List.of(taxBoth));

        TaxResolutionException exAmbiguous = assertThrows(TaxResolutionException.class,
                () -> resolver.resolve(List.of(profileA, profileB), "TVA_19", today));
        assertTrue(exAmbiguous.getMessage().contains("Ambiguïté fiscale"));
        assertTrue(exAmbiguous.getMessage().contains("2 profils trouvés"));
    }

    @Test
    void p23a16_applicableRateChangeRecalculatesProjectedTtcWhileStoredHtRemainsUntouched() {
        Money storedHt = new Money(new BigDecimal("50.000"), tnd, PriceBasis.HT);

        // Scenario A: 19% rate applicable
        ResolvedPurchaseTax tax19 = new ResolvedPurchaseTax(
                "TVA_19", new BigDecimal("0.190"), TaxScope.BOTH, "TN_2026",
                LocalDate.of(2020, 1, 1), null);
        Money projectedTtc19 = resolver.projectAgentPurchaseTtc(storedHt, tax19, canonicalizer);
        assertEquals(new BigDecimal("59.500"), projectedTtc19.amount());
        assertEquals(PriceBasis.TTC, projectedTtc19.priceBasis());

        // Stored HT remains intact
        assertEquals(new BigDecimal("50.000"), storedHt.amount());
        assertEquals(PriceBasis.HT, storedHt.priceBasis());

        // Scenario B: Rate updated to 7% (e.g. regime change)
        ResolvedPurchaseTax tax7 = new ResolvedPurchaseTax(
                "TVA_7", new BigDecimal("0.070"), TaxScope.BOTH, "TN_2026",
                LocalDate.of(2020, 1, 1), null);
        Money projectedTtc7 = resolver.projectAgentPurchaseTtc(storedHt, tax7, canonicalizer);
        assertEquals(new BigDecimal("53.500"), projectedTtc7.amount());
        assertEquals(PriceBasis.TTC, projectedTtc7.priceBasis());

        // Stored HT is still intact and identical
        assertEquals(new BigDecimal("50.000"), storedHt.amount());
        assertEquals(PriceBasis.HT, storedHt.priceBasis());
    }

    @Test
    void projectionRejectsNonHtInputAndExcessScaleWithoutImplicitRounding() {
        ResolvedPurchaseTax tax19 = new ResolvedPurchaseTax(
                "TVA_19", new BigDecimal("0.190"), TaxScope.BOTH, "TN_2026",
                LocalDate.of(2020, 1, 1), null);

        // 1. Non-HT basis input is rejected
        Money ttcInput = new Money(new BigDecimal("10.000"), tnd, PriceBasis.TTC);
        assertThrows(IllegalArgumentException.class,
                () -> resolver.projectAgentPurchaseTtc(ttcInput, tax19, canonicalizer));

        Money legacyInput = new Money(new BigDecimal("10.000"), tnd, PriceBasis.LEGACY_UNKNOWN);
        assertThrows(IllegalArgumentException.class,
                () -> resolver.projectAgentPurchaseTtc(legacyInput, tax19, canonicalizer));

        // 2. Excess scale without exact representation is rejected without implicit HALF_UP
        // 10.001 * 1.19 = 11.90119 (scale 5 > 3 TND scale)
        Money excessScaleHt = new Money(new BigDecimal("10.001"), tnd, PriceBasis.HT);
        IllegalArgumentException exScale = assertThrows(IllegalArgumentException.class,
                () -> resolver.projectAgentPurchaseTtc(excessScaleHt, tax19, canonicalizer));
        assertTrue(exScale.getMessage().contains("scale exceeds"));
    }
}
