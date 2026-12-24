package ch.sghaier.mystocky.domain.entity;

import ch.sghaier.mystocky.entities.facture.ExactInvoiceCostSnapshot;
import ch.sghaier.mystocky.pricing.domain.CurrencyScalePolicy;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceCodec;
import ch.sghaier.mystocky.pricing.internal.persistence.MoneyPersistenceValue;
import jakarta.persistence.*;
import org.hibernate.annotations.OnDelete;
import org.hibernate.annotations.OnDeleteAction;

import java.math.BigDecimal;

@Entity
@Table(name = "invoice_lines")
public class InvoiceLineJpa {

    private static final MoneyPersistenceCodec COST_MONEY_CODEC =
            new MoneyPersistenceCodec(CurrencyScalePolicy.v1());

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @ManyToOne(fetch = FetchType.LAZY)
    @JoinColumn(name = "invoice_id", nullable = false,
            foreignKey = @ForeignKey(name = "fk_invoice_line_invoice"))
    @OnDelete(action = OnDeleteAction.CASCADE)
    private InvoiceJpa invoice;

    private Integer lineIndex;

    private String productId;

    private String serviceCode;

    @Column(name = "source_purchase_invoice_id")
    private String sourcePurchaseInvoiceId;

    private String nomProduit;

    private Double quantite;

    private String unite;

    private Double quantiteBase;

    private String uniteBase;

    private String conversionLabel;

    private String localisation;

    private Double prixUnitaire;

    private Double sousTotal;

    @Column(name = "prix_unitaire_exact", columnDefinition = "TEXT")
    private String prixUnitaireExact;

    @Column(name = "sous_total_exact", columnDefinition = "TEXT")
    private String sousTotalExact;

    private Boolean horsStock;

    private Boolean tvaApplicable;

    private Double tauxTva;

    private Boolean prixTtcSaisi;

    @Column(name = "prix_unit_ht")
    private BigDecimal prixUnitHT;

    @Column(name = "gross_ht")
    private BigDecimal grossHT;

    @Column(name = "net_ht")
    private BigDecimal netHT;

    @Column(name = "vat_amount")
    private BigDecimal vatAmount;

    @Column(name = "total_ttc")
    private BigDecimal totalTTC;

    @Column(name = "prix_unit_ht_exact", columnDefinition = "TEXT")
    private String prixUnitHtExact;

    @Column(name = "gross_ht_exact", columnDefinition = "TEXT")
    private String grossHtExact;

    @Column(name = "net_ht_exact", columnDefinition = "TEXT")
    private String netHtExact;

    @Column(name = "vat_amount_exact", columnDefinition = "TEXT")
    private String vatAmountExact;

    @Column(name = "total_ttc_exact", columnDefinition = "TEXT")
    private String totalTtcExact;

    @Column(name = "cout_unitaire_ht")
    private BigDecimal coutUnitaireHT;

    @Column(name = "cout_total_ht")
    private BigDecimal coutTotalHT;

    @Column(name = "cost_unit_amount_minor", columnDefinition = "INTEGER")
    private Long costUnitAmountMinor;

    @Column(name = "cost_total_amount_minor", columnDefinition = "INTEGER")
    private Long costTotalAmountMinor;

    @Column(name = "cost_currency_code", columnDefinition = "TEXT")
    private String costCurrencyCode;

    @Column(name = "cost_currency_scale", columnDefinition = "INTEGER")
    private Integer costCurrencyScale;

    @Column(name = "cost_price_basis", columnDefinition = "TEXT")
    private String costPriceBasis;

    @Column(name = "cost_scale_policy_version", columnDefinition = "TEXT")
    private String costScalePolicyVersion;

    @Column(columnDefinition = "TEXT")
    private String nouveauProduit;

    private String currencyCode;

    @Column(name = "tax_code", length = 32)
    private String taxCode;

    @Column(name = "tax_name", length = 128)
    private String taxName;

    @Column(name = "tax_treatment")
    private String taxTreatment;

    @Column(name = "tax_rate", columnDefinition = "TEXT")
    private String taxRate;

    @Column(name = "tax_included_in_price")
    private Boolean taxIncludedInPrice;

    public InvoiceLineJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }

    public String getInvoiceId() { return invoice != null ? invoice.getId() : null; }
    public InvoiceJpa getInvoice() { return invoice; }
    public void setInvoice(InvoiceJpa invoice) { this.invoice = invoice; }

    public Integer getLineIndex() { return lineIndex; }
    public void setLineIndex(Integer lineIndex) { this.lineIndex = lineIndex; }

    public String getProductId() { return productId; }
    public void setProductId(String productId) { this.productId = productId; }

    public String getServiceCode() { return serviceCode; }
    public void setServiceCode(String serviceCode) { this.serviceCode = serviceCode; }

    public String getSourcePurchaseInvoiceId() { return sourcePurchaseInvoiceId; }
    public void setSourcePurchaseInvoiceId(String sourcePurchaseInvoiceId) { this.sourcePurchaseInvoiceId = sourcePurchaseInvoiceId; }

    public String getNomProduit() { return nomProduit; }
    public void setNomProduit(String nomProduit) { this.nomProduit = nomProduit; }

    public Double getQuantite() { return quantite; }
    public void setQuantite(Double quantite) { this.quantite = quantite; }

    public String getUnite() { return unite; }
    public void setUnite(String unite) { this.unite = unite; }

    public Double getQuantiteBase() { return quantiteBase; }
    public void setQuantiteBase(Double quantiteBase) { this.quantiteBase = quantiteBase; }

    public String getUniteBase() { return uniteBase; }
    public void setUniteBase(String uniteBase) { this.uniteBase = uniteBase; }

    public String getConversionLabel() { return conversionLabel; }
    public void setConversionLabel(String conversionLabel) { this.conversionLabel = conversionLabel; }

    public String getLocalisation() { return localisation; }
    public void setLocalisation(String localisation) { this.localisation = localisation; }

    public Double getPrixUnitaire() { return prixUnitaire; }
    public void setPrixUnitaire(Double prixUnitaire) { this.prixUnitaire = prixUnitaire; }

    public Double getSousTotal() { return sousTotal; }
    public void setSousTotal(Double sousTotal) { this.sousTotal = sousTotal; }

    public String getPrixUnitaireExact() { return prixUnitaireExact; }
    public void setPrixUnitaireExact(String prixUnitaireExact) { this.prixUnitaireExact = prixUnitaireExact; }

    public String getSousTotalExact() { return sousTotalExact; }
    public void setSousTotalExact(String sousTotalExact) { this.sousTotalExact = sousTotalExact; }

    public Boolean getHorsStock() { return horsStock; }
    public void setHorsStock(Boolean horsStock) { this.horsStock = horsStock; }

    public Boolean getTvaApplicable() { return tvaApplicable; }
    public void setTvaApplicable(Boolean tvaApplicable) { this.tvaApplicable = tvaApplicable; }

    public Double getTauxTva() { return tauxTva; }
    public void setTauxTva(Double tauxTva) { this.tauxTva = tauxTva; }

    public Boolean getPrixTtcSaisi() { return prixTtcSaisi; }
    public void setPrixTtcSaisi(Boolean prixTtcSaisi) { this.prixTtcSaisi = prixTtcSaisi; }

    public BigDecimal getPrixUnitHT() { return prixUnitHT; }
    public void setPrixUnitHT(BigDecimal prixUnitHT) { this.prixUnitHT = prixUnitHT; }

    public BigDecimal getGrossHT() { return grossHT; }
    public void setGrossHT(BigDecimal grossHT) { this.grossHT = grossHT; }

    public BigDecimal getNetHT() { return netHT; }
    public void setNetHT(BigDecimal netHT) { this.netHT = netHT; }

    public BigDecimal getVatAmount() { return vatAmount; }
    public void setVatAmount(BigDecimal vatAmount) { this.vatAmount = vatAmount; }

    public BigDecimal getTotalTTC() { return totalTTC; }
    public void setTotalTTC(BigDecimal totalTTC) { this.totalTTC = totalTTC; }

    public String getPrixUnitHtExact() { return prixUnitHtExact; }
    public void setPrixUnitHtExact(String prixUnitHtExact) { this.prixUnitHtExact = prixUnitHtExact; }

    public String getGrossHtExact() { return grossHtExact; }
    public void setGrossHtExact(String grossHtExact) { this.grossHtExact = grossHtExact; }

    public String getNetHtExact() { return netHtExact; }
    public void setNetHtExact(String netHtExact) { this.netHtExact = netHtExact; }

    public String getVatAmountExact() { return vatAmountExact; }
    public void setVatAmountExact(String vatAmountExact) { this.vatAmountExact = vatAmountExact; }

    public String getTotalTtcExact() { return totalTtcExact; }
    public void setTotalTtcExact(String totalTtcExact) { this.totalTtcExact = totalTtcExact; }

    /** Returns the authoritative exact snapshot when present, otherwise the untouched legacy value. */
    public BigDecimal getCoutUnitaireHT() {
        ExactInvoiceCostSnapshot snapshot = getExactCostSnapshot();
        return snapshot != null ? snapshot.unitCost().amount() : coutUnitaireHT;
    }
    public void setCoutUnitaireHT(BigDecimal coutUnitaireHT) { this.coutUnitaireHT = coutUnitaireHT; }

    /** Returns the authoritative exact snapshot when present, otherwise the untouched legacy value. */
    public BigDecimal getCoutTotalHT() {
        ExactInvoiceCostSnapshot snapshot = getExactCostSnapshot();
        return snapshot != null ? snapshot.totalCost().amount() : coutTotalHT;
    }
    public void setCoutTotalHT(BigDecimal coutTotalHT) { this.coutTotalHT = coutTotalHT; }

    public ExactInvoiceCostSnapshot getExactCostSnapshot() {
        if (costUnitAmountMinor == null && costTotalAmountMinor == null
                && costCurrencyCode == null && costCurrencyScale == null
                && costPriceBasis == null && costScalePolicyVersion == null) {
            return null;
        }
        MoneyPersistenceValue unitValue = new MoneyPersistenceValue(costUnitAmountMinor, costCurrencyCode,
                costCurrencyScale, costPriceBasis, costScalePolicyVersion);
        MoneyPersistenceValue totalValue = new MoneyPersistenceValue(costTotalAmountMinor, costCurrencyCode,
                costCurrencyScale, costPriceBasis, costScalePolicyVersion);
        return new ExactInvoiceCostSnapshot(COST_MONEY_CODEC.decode(unitValue),
                COST_MONEY_CODEC.decode(totalValue), costScalePolicyVersion);
    }

    /** Encodes both amounts before mutating the entity, so an overflow cannot leave a partial snapshot. */
    public void setExactCostSnapshot(ExactInvoiceCostSnapshot snapshot) {
        if (snapshot == null) {
            costUnitAmountMinor = null;
            costTotalAmountMinor = null;
            costCurrencyCode = null;
            costCurrencyScale = null;
            costPriceBasis = null;
            costScalePolicyVersion = null;
            return;
        }
        MoneyPersistenceValue unitValue = COST_MONEY_CODEC.encode(snapshot.unitCost());
        MoneyPersistenceValue totalValue = COST_MONEY_CODEC.encode(snapshot.totalCost());
        if (!unitValue.currencyCode().equals(totalValue.currencyCode())
                || !unitValue.currencyScale().equals(totalValue.currencyScale())
                || !unitValue.priceBasis().equals(totalValue.priceBasis())
                || !unitValue.scalePolicyVersion().equals(totalValue.scalePolicyVersion())
                || !snapshot.scalePolicyVersion().equals(unitValue.scalePolicyVersion())) {
            throw new IllegalArgumentException("Invoice cost snapshot metadata is inconsistent");
        }

        costUnitAmountMinor = unitValue.amountMinor();
        costTotalAmountMinor = totalValue.amountMinor();
        costCurrencyCode = unitValue.currencyCode();
        costCurrencyScale = unitValue.currencyScale();
        costPriceBasis = unitValue.priceBasis();
        costScalePolicyVersion = unitValue.scalePolicyVersion();
        currencyCode = unitValue.currencyCode();
        coutUnitaireHT = null;
        coutTotalHT = null;
    }

    public Long getCostUnitAmountMinor() { return costUnitAmountMinor; }
    public Long getCostTotalAmountMinor() { return costTotalAmountMinor; }
    public String getCostCurrencyCode() { return costCurrencyCode; }
    public Integer getCostCurrencyScale() { return costCurrencyScale; }
    public String getCostPriceBasis() { return costPriceBasis; }
    public String getCostScalePolicyVersion() { return costScalePolicyVersion; }

    public String getNouveauProduit() { return nouveauProduit; }
    public void setNouveauProduit(String nouveauProduit) { this.nouveauProduit = nouveauProduit; }

    public String getCurrencyCode() { return currencyCode; }
    public void setCurrencyCode(String currencyCode) { this.currencyCode = currencyCode; }

    public String getTaxCode() { return taxCode; }
    public void setTaxCode(String taxCode) { this.taxCode = taxCode; }

    public String getTaxName() { return taxName; }
    public void setTaxName(String taxName) { this.taxName = taxName; }

    public String getTaxTreatment() { return taxTreatment; }
    public void setTaxTreatment(String taxTreatment) { this.taxTreatment = taxTreatment; }

    public String getTaxRate() { return taxRate; }
    public void setTaxRate(String taxRate) { this.taxRate = taxRate; }

    public Boolean getTaxIncludedInPrice() { return taxIncludedInPrice; }
    public void setTaxIncludedInPrice(Boolean taxIncludedInPrice) { this.taxIncludedInPrice = taxIncludedInPrice; }
}
