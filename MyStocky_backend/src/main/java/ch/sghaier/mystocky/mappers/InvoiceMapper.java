package ch.sghaier.mystocky.mappers;

import ch.sghaier.mystocky.entities.facture.EInvoiceSignatureData;
import ch.sghaier.mystocky.entities.facture.ExactInvoiceCostSnapshot;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureNature;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.InvoiceTaxSummary;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.NouveauProduitFacture;
import ch.sghaier.mystocky.entities.facture.PaiementFacture;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.entities.facture.TaxTreatment;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceLineJpa;
import ch.sghaier.mystocky.domain.entity.InvoicePaymentJpa;
import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import com.fasterxml.jackson.core.JsonProcessingException;
import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.SerializationFeature;
import com.fasterxml.jackson.datatype.jsr310.JavaTimeModule;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Component;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Collections;
import java.util.List;
import java.util.UUID;

import ch.sghaier.mystocky.services.pricing.PricingDomainService;

@Component
@Slf4j
public class InvoiceMapper {

    private final ObjectMapper objectMapper;

    public InvoiceMapper() {
        ObjectMapper om = new ObjectMapper();
        om.registerModule(new JavaTimeModule());
        om.disable(SerializationFeature.WRITE_DATES_AS_TIMESTAMPS);
        this.objectMapper = om;
    }

    // ============ FORWARD: Facture â†’ JPA ============

    public InvoiceJpa toInvoiceJpa(Facture f) {
        if (f == null) return null;
        InvoiceJpa jpa = new InvoiceJpa();
        jpa.setId(f.getId());
        jpa.setType(f.getType() != null ? f.getType().name() : "VENTE");
        jpa.setNature(f.getNature() != null ? f.getNature().name() : "AUTRE");
        jpa.setNumeroFacture(f.getNumeroFacture());
        jpa.setFournisseurId(f.getFournisseurId());
        jpa.setFournisseur(f.getFournisseur());
        jpa.setVendeurId(f.getVendeur() != null ? f.getVendeur().getNom() : null);
        jpa.setAcheteurId(f.getAcheteur() != null ? f.getAcheteur().getNom() : null);
        jpa.setCustomerLongId(f.getAcheteur() != null ? f.getAcheteur().getCustomerId() : null);
        jpa.setDateEmission(f.getDateEmission() != null ? f.getDateEmission().atStartOfDay() : LocalDateTime.now());
        jpa.setAgentId(f.getAgentId());
        jpa.setSessionId(f.getSessionId());
        jpa.setMontantHt(toDouble(f.getMontantHT()));
        jpa.setTva(toDouble(f.getTva()));
        jpa.setMontantTtc(toDouble(f.getMontantTTC()));
        if (!f.isLegacyFinancialSnapshot()) {
            jpa.setMontantHtExact(toExact(f.getMontantHT()));
            jpa.setTvaExact(toExact(f.getTva()));
            jpa.setMontantTtcExact(toExact(f.getMontantTTC()));
        }
        jpa.setRemiseGlobale(toDouble(f.getRemiseGlobale()));
        if (!f.isLegacyFinancialSnapshot()) {
            jpa.setRemiseGlobaleExact(toExact(f.getRemiseGlobale()));
        }
        jpa.setStockExitProcessed(f.isStockExitProcessed());
        jpa.setTvaApplicable(f.getTvaApplicable() != null ? f.getTvaApplicable() : Boolean.TRUE);
        jpa.setTauxTva(toDouble(f.getTauxTva()));
        jpa.setStatut(f.getStatut() != null ? f.getStatut().name() : "EN_ATTENTE");
        jpa.setPaidByUserId(f.getPaidByUserId());
        jpa.setModePaiement(f.getModePaiement() != null ? f.getModePaiement().name() : null);
        jpa.setMontantPaye(toDouble(f.getMontantPaye()));
        if (!f.isLegacyPaidSnapshot()) {
            jpa.setMontantPayeExact(toExact(f.getMontantPaye()));
        }
        jpa.setDatePaiement(f.getDatePaiement());
        jpa.setEInvoiceSignature(toJson(f.getEInvoiceSignatureData()));
        jpa.setDocumentScanne(f.getDocumentScanne());
        jpa.setDocumentNom(f.getDocumentNom());
        jpa.setDocumentType(f.getTypeDocument());
        jpa.setAnnuleeParUserId(f.getAnnuleeParUserId());
        jpa.setDateAnnulation(f.getDateAnnulation());
        jpa.setMotifAnnulation(f.getMotifAnnulation());
        jpa.setDateCreation(f.getDateCreation() != null ? f.getDateCreation() : LocalDateTime.now());
        jpa.setDateModification(f.getDateModification() != null ? f.getDateModification() : LocalDateTime.now());
        jpa.setCurrencyCode(f.getCurrencyCode());
        jpa.setTaxSummaryJson(f.isLegacyFinancialSnapshot()
                ? f.getLegacyTaxSummaryJson()
                : toJson(f.getTaxSummary()));
        return jpa;
    }

    public List<InvoiceLineJpa> toLineJpas(InvoiceJpa invoice, List<LigneFacture> lignes) {
        return toLineJpas(invoice, lignes, false);
    }

    public List<InvoiceLineJpa> toLineJpas(
            InvoiceJpa invoice,
            List<LigneFacture> lignes,
            boolean legacyFinancialSnapshot
    ) {
        if (lignes == null) return Collections.emptyList();
        List<InvoiceLineJpa> result = new ArrayList<>(lignes.size());
        for (int i = 0; i < lignes.size(); i++) {
            LigneFacture l = lignes.get(i);
            if (l == null) continue;
            InvoiceLineJpa jpa = new InvoiceLineJpa();
            jpa.setId(l.getId());
            jpa.setInvoice(invoice);
            jpa.setLineIndex(i);
            jpa.setProductId(l.getProduitId());
            jpa.setServiceCode(l.getServiceId());
            jpa.setSourcePurchaseInvoiceId(l.getSourcePurchaseInvoiceId());
            jpa.setNomProduit(l.getNomProduit());
            jpa.setQuantite(l.getQuantite() != null ? l.getQuantite() : 0.0);
            jpa.setUnite(l.getUnite());
            jpa.setQuantiteBase(l.getQuantiteBase());
            jpa.setUniteBase(l.getUniteBase());
            jpa.setConversionLabel(l.getConversionLabel());
            jpa.setLocalisation(l.getLocalisation());
            jpa.setPrixUnitaire(toDouble(l.getPrixUnitaire()));
            jpa.setSousTotal(toDouble(l.getSousTotal()));
            if (!legacyFinancialSnapshot) {
                jpa.setPrixUnitaireExact(toExact(l.getPrixUnitaire()));
                jpa.setSousTotalExact(toExact(l.getSousTotal()));
            }
            jpa.setHorsStock(l.getHorsStock() != null ? l.getHorsStock() : Boolean.FALSE);
            jpa.setTvaApplicable(l.getTvaApplicable() != null ? l.getTvaApplicable() : Boolean.TRUE);
            jpa.setTauxTva(toDouble(l.getTauxTva()));
            jpa.setPrixTtcSaisi(l.getPrixTtcSaisi());
            jpa.setPrixUnitHT(l.getPrixUnitHT());
            jpa.setGrossHT(l.getGrossHT());
            jpa.setNetHT(l.getNetHT());
            jpa.setVatAmount(l.getVatAmount());
            jpa.setTotalTTC(l.getTotalTTC());
            if (!legacyFinancialSnapshot) {
                jpa.setPrixUnitHtExact(toExact(l.getPrixUnitHT()));
                jpa.setGrossHtExact(toExact(l.getGrossHT()));
                jpa.setNetHtExact(toExact(l.getNetHT()));
                jpa.setVatAmountExact(toExact(l.getVatAmount()));
                jpa.setTotalTtcExact(toExact(l.getTotalTTC()));
            }
            if (l.getExactCostSnapshot() != null) {
                jpa.setExactCostSnapshot(l.getExactCostSnapshot());
            } else {
                // Historical rows stay in the legacy columns; no inferred exact snapshot is created.
                jpa.setExactCostSnapshot(null);
                jpa.setCoutUnitaireHT(l.getCoutUnitaireHT());
                jpa.setCoutTotalHT(l.getCoutTotalHT());
            }
            jpa.setNouveauProduit(toJson(l.getNouveauProduit()));
            jpa.setTaxCode(l.getTaxCode());
            jpa.setTaxName(l.getTaxName());
            jpa.setTaxRate(l.getTaxRate() != null ? l.getTaxRate().toPlainString() : null);
            if (!legacyFinancialSnapshot) {
                jpa.setTaxTreatment(l.getTaxTreatment() != null ? l.getTaxTreatment().name() : null);
            }
            jpa.setTaxIncludedInPrice(l.getTaxIncludedInPrice());
            result.add(jpa);
        }
        return result;
    }

    public List<InvoicePaymentJpa> toPaymentJpas(InvoiceJpa invoice, List<PaiementFacture> paiements) {
        if (paiements == null) return Collections.emptyList();
        List<InvoicePaymentJpa> result = new ArrayList<>(paiements.size());
        for (PaiementFacture p : paiements) {
            if (p == null) continue;
            InvoicePaymentJpa jpa = new InvoicePaymentJpa();
            jpa.setInvoice(invoice);
            jpa.setUserId(p.getUserId());
            jpa.setModePaiement(p.getModePaiement() != null ? p.getModePaiement().name() : null);
            jpa.setMontant(toDouble(p.getMontant()));
            if (!p.isLegacyFinancialSnapshot()) {
                jpa.setMontantExact(toExact(p.getMontant()));
            }
            jpa.setDatePaiement(p.getDatePaiement());
            jpa.setDateEcheance(p.getDateEcheance() != null ? p.getDateEcheance().atStartOfDay() : null);
            jpa.setReference(p.getReference());
            jpa.setCumulPaye(toDouble(p.getCumulPaye()));
            if (!p.isLegacyCumulativeSnapshot()) {
                jpa.setCumulPayeExact(toExact(p.getCumulPaye()));
            }
            jpa.setResteApresPaiement(toDouble(p.getResteApresPaiement()));
            if (!p.isLegacyRemainingSnapshot()) {
                jpa.setResteApresPaiementExact(toExact(p.getResteApresPaiement()));
            }
            jpa.setMontantRecu(toDouble(p.getMontantRecu()));
            if (!p.isLegacyFinancialSnapshot()) {
                jpa.setMontantRecuExact(toExact(p.getMontantRecu()));
            }
            jpa.setMontantRendu(toDouble(p.getMontantRendu()));
            if (!p.isLegacyFinancialSnapshot()) {
                jpa.setMontantRenduExact(toExact(p.getMontantRendu()));
            }
            jpa.setIdempotencyKey(p.getIdempotencyKey());
            result.add(jpa);
        }
        return result;
    }

    public List<InvoiceReturnJpa> toReturnJpas(InvoiceJpa invoice, List<RetourFacture> retours) {
        if (retours == null) return Collections.emptyList();
        List<InvoiceReturnJpa> result = new ArrayList<>(retours.size());
        for (RetourFacture r : retours) {
            if (r == null) continue;
            InvoiceReturnJpa jpa = new InvoiceReturnJpa();
            String returnId = r.getId();
            if (returnId == null || returnId.isBlank()) {
                returnId = UUID.randomUUID().toString();
                r.setId(returnId);
            }
            jpa.setReturnId(returnId);
            jpa.setLineIndex(r.getLigneIndex());
            jpa.setStockMovementApplied(r.getStockMovementApplied() != null ? r.getStockMovementApplied() : Boolean.TRUE);
            jpa.setInvoice(invoice);
            jpa.setProductId(r.getProduitId());
            jpa.setServiceCode(r.getServiceId());
            jpa.setNomProduit(r.getNomProduit());
            jpa.setUnite(r.getUnite());
            jpa.setQuantite(r.getQuantite() != null ? r.getQuantite() : 0.0);
            jpa.setLocalisation(r.getLocalisation());
            jpa.setPrixUnitaire(toDouble(r.getPrixUnitaire()));
            if (!r.isLegacyFinancialSnapshot()) {
                jpa.setPrixUnitaireExact(toExact(r.getPrixUnitaire()));
            }
            jpa.setMontantHtRetour(toDouble(r.getMontantHtRetour()));
            if (!r.isLegacyFinancialSnapshot()) {
                jpa.setMontantHtRetourExact(toExact(r.getMontantHtRetour()));
            }
            jpa.setMontantTvaRetour(toDouble(r.getMontantTvaRetour()));
            if (!r.isLegacyFinancialSnapshot()) {
                jpa.setMontantTvaRetourExact(toExact(r.getMontantTvaRetour()));
            }
            jpa.setMontantTtcRetour(toDouble(r.getMontantTtcRetour()));
            if (!r.isLegacyFinancialSnapshot()) {
                jpa.setMontantTtcRetourExact(toExact(r.getMontantTtcRetour()));
            }
            jpa.setTvaApplicable(r.getTvaApplicable());
            jpa.setTauxTva(toDouble(r.getTauxTva()));
            jpa.setPrixTtcSaisi(r.getPrixTtcSaisi() != null ? r.getPrixTtcSaisi() : Boolean.FALSE);
            jpa.setAvoirNumero(r.getAvoirNumero());
            jpa.setMontantAvoir(toDouble(r.getMontantAvoir()));
            if (!r.isLegacyFinancialSnapshot()) {
                jpa.setMontantAvoirExact(toExact(r.getMontantAvoir()));
            }
            jpa.setMotif(r.getMotif());
            jpa.setUserId(r.getUserId());
            jpa.setDateRetour(r.getDateRetour());
            jpa.setActif(r.getActif() != null ? r.getActif() : Boolean.TRUE);
            jpa.setAnnuleParUserId(r.getAnnuleParUserId());
            jpa.setMotifAnnulation(r.getMotifAnnulation());
            jpa.setDateAnnulation(r.getDateAnnulation());
            result.add(jpa);
        }
        return result;
    }

    // ============ REVERSE: JPA â†’ Facture ============

    public Facture toFacture(InvoiceJpa inv, List<InvoiceLineJpa> lines, List<InvoicePaymentJpa> payments, List<InvoiceReturnJpa> returns) {
        if (inv == null) return null;
        Facture f = new Facture();
        f.setId(inv.getId());
        f.setType(safeEnum(TypeFacture.class, inv.getType(), TypeFacture.VENTE));
        f.setNature(safeEnum(FactureNature.class, inv.getNature(), FactureNature.AUTRE));
        f.setNumeroFacture(inv.getNumeroFacture());
        f.setFournisseurId(inv.getFournisseurId());
        f.setFournisseur(inv.getFournisseur());
        if (inv.getVendeurId() != null) {
            f.setVendeur(FactureParty.builder().nom(inv.getVendeurId()).build());
        }
        if (inv.getAcheteurId() != null) {
            f.setAcheteur(FactureParty.builder()
                .nom(inv.getAcheteurId())
                .customerId(inv.getCustomerLongId())
                .build());
        }
        f.setDateEmission(inv.getDateEmission() != null ? inv.getDateEmission().toLocalDate() : null);
        f.setAgentId(inv.getAgentId());
        f.setSessionId(inv.getSessionId());
        f.setLignes(toLigneFactures(inv.getId(), lines));
        f.setLegacyFinancialSnapshot(inv.getId() != null
                && inv.getMontantHtExact() == null
                && inv.getTvaExact() == null
                && inv.getMontantTtcExact() == null
                && (inv.getMontantHt() != null || inv.getTva() != null || inv.getMontantTtc() != null));
        if (f.isLegacyFinancialSnapshot()) {
            f.setLegacyTaxSummaryJson(inv.getTaxSummaryJson());
        }

        // R2.2-F: Aggregate invoice-level profit from lines with historical cost snapshot
        computeInvoiceLevelProfit(f);

        f.setMontantHT(fromExact(inv.getMontantHtExact(), inv.getMontantHt()));
        f.setTva(fromExact(inv.getTvaExact(), inv.getTva()));
        f.setMontantTTC(fromExact(inv.getMontantTtcExact(), inv.getMontantTtc()));
        f.setRemiseGlobale(fromExact(inv.getRemiseGlobaleExact(), inv.getRemiseGlobale()));
        f.setStockExitProcessed(inv.isStockExitProcessed());
        f.setTvaApplicable(inv.getTvaApplicable() != null ? inv.getTvaApplicable() : Boolean.TRUE);
        f.setTauxTva(fromDouble(inv.getTauxTva()));
        f.setStatut(safeEnum(FactureStatus.class, inv.getStatut(), FactureStatus.EN_ATTENTE));
        f.setPaidByUserId(inv.getPaidByUserId());
        f.setModePaiement(safeEnum(ModePaiement.class, inv.getModePaiement(), null));
        f.setMontantPaye(fromExact(inv.getMontantPayeExact(), inv.getMontantPaye()));
        f.setLegacyPaidSnapshot(inv.getMontantPayeExact() == null && inv.getMontantPaye() != null);
        f.setDatePaiement(inv.getDatePaiement());
        f.setHistoriquePaiements(toPaiementFactures(payments));
        f.setHistoriqueRetours(toRetourFactures(returns));
        f.setAnnuleeParUserId(inv.getAnnuleeParUserId());
        f.setDateAnnulation(inv.getDateAnnulation());
        f.setMotifAnnulation(inv.getMotifAnnulation());
        f.setDocumentScanne(inv.getDocumentScanne());
        f.setDocumentNom(inv.getDocumentNom());
        f.setTypeDocument(inv.getDocumentType());
        f.setEInvoiceSignatureData(fromJson(inv.getEInvoiceSignature(), EInvoiceSignatureData.class));
        f.setDateCreation(inv.getDateCreation());
        f.setDateModification(inv.getDateModification());
        f.setCurrencyCode(inv.getCurrencyCode());
        f.setTaxSummary(fromJsonList(inv.getTaxSummaryJson()));
        return f;
    }

    public List<LigneFacture> toLigneFactures(String invoiceId, List<InvoiceLineJpa> lines) {
        if (lines == null) return Collections.emptyList();
        List<LigneFacture> result = new ArrayList<>(lines.size());
        for (InvoiceLineJpa l : lines) {
            if (l == null) continue;
            LigneFacture ligne = new LigneFacture();
            ligne.setId(l.getId());
            ligne.setProduitId(l.getProductId());
            ligne.setServiceId(l.getServiceCode());
            ligne.setSourcePurchaseInvoiceId(l.getSourcePurchaseInvoiceId());
            ligne.setNomProduit(l.getNomProduit());
            ligne.setQuantite(l.getQuantite());
            ligne.setUnite(l.getUnite());
            ligne.setQuantiteBase(l.getQuantiteBase());
            ligne.setUniteBase(l.getUniteBase());
            ligne.setConversionLabel(l.getConversionLabel());
            ligne.setLocalisation(l.getLocalisation());
            ligne.setPrixUnitaire(fromExact(l.getPrixUnitaireExact(), l.getPrixUnitaire()));
            ligne.setSousTotal(fromExact(l.getSousTotalExact(), l.getSousTotal()));
            ligne.setHorsStock(l.getHorsStock() != null ? l.getHorsStock() : Boolean.FALSE);
            ligne.setTvaApplicable(l.getTvaApplicable() != null ? l.getTvaApplicable() : Boolean.TRUE);
            ligne.setTauxTva(fromDouble(l.getTauxTva()));
            ligne.setPrixTtcSaisi(l.getPrixTtcSaisi());
            ligne.setPrixUnitHT(fromExact(l.getPrixUnitHtExact(), l.getPrixUnitHT()));
            ligne.setGrossHT(fromExact(l.getGrossHtExact(), l.getGrossHT()));
            ligne.setNetHT(fromExact(l.getNetHtExact(), l.getNetHT()));
            ligne.setVatAmount(fromExact(l.getVatAmountExact(), l.getVatAmount()));
            ligne.setTotalTTC(fromExact(l.getTotalTtcExact(), l.getTotalTTC()));
            ExactInvoiceCostSnapshot exactCostSnapshot = l.getExactCostSnapshot();
            ligne.setExactCostSnapshot(exactCostSnapshot);
            // Exact v2 values are authoritative; otherwise the getters provide the untouched legacy values.
            ligne.setCoutUnitaireHT(l.getCoutUnitaireHT());
            ligne.setCoutTotalHT(l.getCoutTotalHT());
            // R2.2-F: Deterministic profit/margin per line from historical cost snapshot
            BigDecimal lineProfitHT = PricingDomainService.computeHistoricalProfitHT(l.getNetHT(), l.getCoutTotalHT());
            ligne.setProfitHT(lineProfitHT);
            ligne.setMargePct(PricingDomainService.computeHistoricalMarginPct(lineProfitHT, l.getNetHT()));
            ligne.setNouveauProduit(fromJson(l.getNouveauProduit(), NouveauProduitFacture.class));
            ligne.setTaxCode(l.getTaxCode());
            ligne.setTaxName(l.getTaxName());
            ligne.setTaxRate(l.getTaxRate() != null ? new BigDecimal(l.getTaxRate()) : null);
            ligne.setTaxTreatment(safeEnum(TaxTreatment.class, l.getTaxTreatment(), null));
            ligne.setTaxIncludedInPrice(l.getTaxIncludedInPrice());
            result.add(ligne);
        }
        return result;
    }

    /**
     * R2.2-F: Compute invoice-level totalCostHT, profitHT and margePct
     * from the per-line historical cost snapshot.
     * Only lines with a non-null coutTotalHT contribute.
     * If zero lines have a snapshot, the invoice-level values remain null.
     */
    private void computeInvoiceLevelProfit(Facture f) {
        if (f.getLignes() == null || f.getLignes().isEmpty()) return;

        BigDecimal totalCost = null;
        BigDecimal totalNetHT = null;

        for (LigneFacture ligne : f.getLignes()) {
            if (ligne.getCoutTotalHT() != null && ligne.getNetHT() != null) {
                if (totalCost == null) {
                    totalCost = BigDecimal.ZERO;
                    totalNetHT = BigDecimal.ZERO;
                }
                totalCost = totalCost.add(ligne.getCoutTotalHT());
                totalNetHT = totalNetHT.add(ligne.getNetHT());
            }
        }

        if (totalCost == null) {
            // No lines with historical cost — invoice-level stays null
            return;
        }

        totalCost = totalCost.setScale(3, RoundingMode.HALF_UP);
        f.setTotalCostHT(totalCost);

        BigDecimal invoiceProfitHT = PricingDomainService.computeHistoricalProfitHT(totalNetHT, totalCost);
        f.setProfitHT(invoiceProfitHT);
        f.setMargePct(PricingDomainService.computeHistoricalMarginPct(invoiceProfitHT, totalNetHT));
    }

    public List<PaiementFacture> toPaiementFactures(List<InvoicePaymentJpa> payments) {
        if (payments == null) return Collections.emptyList();
        List<PaiementFacture> result = new ArrayList<>(payments.size());
        for (InvoicePaymentJpa p : payments) {
            if (p == null) continue;
            PaiementFacture pf = new PaiementFacture();
            pf.setUserId(p.getUserId());
            pf.setModePaiement(safeEnum(ModePaiement.class, p.getModePaiement(), null));
            pf.setLegacyFinancialSnapshot(p.getMontantExact() == null);
            pf.setMontant(fromExact(p.getMontantExact(), p.getMontant()));
            pf.setDatePaiement(p.getDatePaiement());
            pf.setDateEcheance(p.getDateEcheance() != null ? p.getDateEcheance().toLocalDate() : null);
            pf.setReference(p.getReference());
            pf.setCumulPaye(fromExact(p.getCumulPayeExact(), p.getCumulPaye()));
            pf.setLegacyCumulativeSnapshot(p.getCumulPayeExact() == null);
            Double remaining = p.getResteApresPaiement() != null
                    ? p.getResteApresPaiement() : p.getResteApres();
            pf.setResteApresPaiement(fromExact(p.getResteApresPaiementExact(), remaining));
            pf.setLegacyRemainingSnapshot(p.getResteApresPaiementExact() == null);
            pf.setMontantRecu(fromExact(p.getMontantRecuExact(), p.getMontantRecu()));
            pf.setMontantRendu(fromExact(p.getMontantRenduExact(), p.getMontantRendu()));
            result.add(pf);
        }
        return result;
    }

    public List<RetourFacture> toRetourFactures(List<InvoiceReturnJpa> returns) {
        if (returns == null) return Collections.emptyList();
        List<RetourFacture> result = new ArrayList<>(returns.size());
        for (InvoiceReturnJpa r : returns) {
            if (r == null) continue;
            RetourFacture rf = new RetourFacture();
            String returnId = r.getReturnId();
            if (returnId == null || returnId.isBlank()) {
                returnId = r.getId() != null ? "LEGACY-RETURN-" + r.getId() : UUID.randomUUID().toString();
            }
            rf.setId(returnId);
            rf.setLigneIndex(r.getLineIndex());
            rf.setStockMovementId(r.getStockMovementId());
            rf.setCancellationMovementId(r.getCancellationMovementId());
            rf.setStockMovementApplied(r.getStockMovementApplied());
            rf.setProduitId(r.getProductId());
            rf.setServiceId(r.getServiceCode());
            rf.setNomProduit(r.getNomProduit());
            rf.setUnite(r.getUnite());
            rf.setQuantite(r.getQuantite());
            rf.setLocalisation(r.getLocalisation());
            rf.setLegacyFinancialSnapshot(r.getMontantTtcRetourExact() == null);
            rf.setPrixUnitaire(fromExact(r.getPrixUnitaireExact(), r.getPrixUnitaire()));
            rf.setMontantHtRetour(fromExact(r.getMontantHtRetourExact(), r.getMontantHtRetour()));
            rf.setMontantTvaRetour(fromExact(r.getMontantTvaRetourExact(), r.getMontantTvaRetour()));
            rf.setMontantTtcRetour(fromExact(r.getMontantTtcRetourExact(), r.getMontantTtcRetour()));
            rf.setTvaApplicable(r.getTvaApplicable());
            rf.setTauxTva(fromDouble(r.getTauxTva()));
            rf.setPrixTtcSaisi(r.getPrixTtcSaisi() != null ? r.getPrixTtcSaisi() : Boolean.FALSE);
            rf.setAvoirNumero(r.getAvoirNumero());
            rf.setMontantAvoir(fromExact(r.getMontantAvoirExact(), r.getMontantAvoir()));
            rf.setMotif(r.getMotif());
            rf.setUserId(r.getUserId());
            rf.setDateRetour(r.getDateRetour());
            rf.setActif(r.getActif() != null ? r.getActif() : Boolean.TRUE);
            rf.setAnnuleParUserId(r.getAnnuleParUserId());
            rf.setMotifAnnulation(r.getMotifAnnulation());
            rf.setDateAnnulation(r.getDateAnnulation());
            result.add(rf);
        }
        return result;
    }

    // ============ HELPERS ============

    private Double toDouble(BigDecimal bd) {
        return bd != null ? bd.doubleValue() : 0.0;
    }

    private String toExact(BigDecimal value) {
        return value != null ? value.toPlainString() : null;
    }

    private BigDecimal fromDouble(Double d) {
        return d != null ? BigDecimal.valueOf(d) : BigDecimal.ZERO;
    }

    private BigDecimal fromExact(String exact, Double fallback) {
        return exact != null ? new BigDecimal(exact) : fromDouble(fallback);
    }

    private BigDecimal fromExact(String exact, BigDecimal fallback) {
        return exact != null ? new BigDecimal(exact) : fallback;
    }

    private String toJson(Object obj) {
        if (obj == null) return "{}";
        try {
            return objectMapper.writeValueAsString(obj);
        } catch (JsonProcessingException e) {
            log.warn("Failed to serialize {} to JSON: {}", obj.getClass().getSimpleName(), e.getMessage());
            return "{}";
        }
    }

    private <T> T fromJson(String json, Class<T> clazz) {
        if (json == null || json.isBlank() || "{}".equals(json.trim())) return null;
        try {
            return objectMapper.readValue(json, clazz);
        } catch (JsonProcessingException e) {
            log.warn("Failed to deserialize JSON to {}: {}", clazz.getSimpleName(), e.getMessage());
            return null;
        }
    }

    private List<InvoiceTaxSummary> fromJsonList(String json) {
        if (json == null || json.isBlank() || "[]".equals(json.trim()) || "{}".equals(json.trim())) {
            return List.of();
        }
        try {
            return objectMapper.readValue(json, new TypeReference<List<InvoiceTaxSummary>>() {});
        } catch (JsonProcessingException e) {
            log.warn("Failed to deserialize JSON to List<InvoiceTaxSummary>: {}", e.getMessage());
            return List.of();
        }
    }

    private <E extends Enum<E>> E safeEnum(Class<E> enumClass, String value, E defaultValue) {
        if (value == null) return defaultValue;
        try {
            return Enum.valueOf(enumClass, value);
        } catch (IllegalArgumentException e) {
            log.warn("Unknown enum value {} for {}, using default", value, enumClass.getSimpleName());
            return defaultValue;
        }
    }
}
