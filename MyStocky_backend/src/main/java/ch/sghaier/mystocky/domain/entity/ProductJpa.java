package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.PrePersist;
import jakarta.persistence.Table;
import java.math.BigDecimal;
import java.time.LocalDateTime;

import jakarta.persistence.UniqueConstraint;

@Entity
@Table(
    name = "products",
    uniqueConstraints = {
        @UniqueConstraint(
            name = "uk_products_sku",
            columnNames = "sku"
        )
    }
)
public class ProductJpa {

    @Id
    @Column(name = "id", nullable = false)
    private String id;

    @Column(name = "sku")
    private String sku;

    @Column(name = "nom")
    private String nom;

    @Column(name = "description")
    private String description;

    @Column(name = "categorie_id")
    private String categorieId;

    @Column(name = "code_barres")
    private String codeBarres;

    @Column(name = "actif")
    private Boolean actif;

    @Column(name = "statut")
    private String statut;

    @Column(name = "base_unit")
    private String baseUnit;

    @Column(name = "attributs", columnDefinition = "TEXT")
    private String attributs;

    @Column(name = "prix_achat")
    private BigDecimal prixAchat;

    @Column(name = "prix_vente")
    private BigDecimal prixVente;

    @Column(name = "tax_code")
    private String taxCode;

    @Column(name = "taux_tva")
    private BigDecimal tauxTva;

    @Column(name = "devise")
    private String devise;

    @Column(name = "pricing_schema_version", nullable = false)
    private Integer pricingSchemaVersion;

    @Column(name = "unit_pricing_schema_version", nullable = false)
    private Integer unitPricingSchemaVersion;

    @Column(name = "prix_achat_minor", columnDefinition = "INTEGER")
    private Long prixAchatMinor;

    @Column(name = "prix_achat_currency")
    private String prixAchatCurrency;

    @Column(name = "prix_achat_scale")
    private Integer prixAchatScale;

    @Column(name = "prix_achat_basis")
    private String prixAchatBasis;

    @Column(name = "prix_achat_scale_policy")
    private String prixAchatScalePolicy;

    @Column(name = "prix_vente_minor", columnDefinition = "INTEGER")
    private Long prixVenteMinor;

    @Column(name = "prix_vente_currency")
    private String prixVenteCurrency;

    @Column(name = "prix_vente_scale")
    private Integer prixVenteScale;

    @Column(name = "prix_vente_basis")
    private String prixVenteBasis;

    @Column(name = "prix_vente_scale_policy")
    private String prixVenteScalePolicy;

    @Column(name = "date_creation")
    private LocalDateTime dateCreation;

    @Column(name = "date_modification")
    private LocalDateTime dateModification;

    @Column(name = "cree_par_user_id")
    private String creeParUserId;

    @Column(name = "modifie_par_user_id")
    private String modifieParUserId;

    @Column(name = "version")
    private Integer version;

    private String unitSystem;

    public ProductJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getSku() { return sku; }
    public void setSku(String sku) { this.sku = sku; }
    public String getNom() { return nom; }
    public void setNom(String nom) { this.nom = nom; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public String getCategorieId() { return categorieId; }
    public void setCategorieId(String categorieId) { this.categorieId = categorieId; }
    public String getCodeBarres() { return codeBarres; }
    public void setCodeBarres(String codeBarres) { this.codeBarres = codeBarres; }
    public Boolean getActif() { return actif; }
    public void setActif(Boolean actif) { this.actif = actif; }
    public String getStatut() { return statut; }
    public void setStatut(String statut) { this.statut = statut; }
    public String getBaseUnit() { return baseUnit; }
    public void setBaseUnit(String baseUnit) { this.baseUnit = baseUnit; }
    public String getAttributs() { return attributs; }
    public void setAttributs(String attributs) { this.attributs = attributs; }
    public BigDecimal getPrixAchat() { return prixAchat; }
    public void setPrixAchat(BigDecimal prixAchat) { this.prixAchat = prixAchat; }
    public BigDecimal getPrixVente() { return prixVente; }
    public void setPrixVente(BigDecimal prixVente) { this.prixVente = prixVente; }
    public BigDecimal getTauxTva() { return tauxTva; }
    public void setTauxTva(BigDecimal tauxTva) { this.tauxTva = tauxTva; }
    public String getTaxCode() { return taxCode; }
    public void setTaxCode(String taxCode) { this.taxCode = taxCode; }
    public String getDevise() { return devise; }
    public void setDevise(String devise) { this.devise = devise; }
    public LocalDateTime getDateCreation() { return dateCreation; }
    public void setDateCreation(LocalDateTime dateCreation) { this.dateCreation = dateCreation; }
    public LocalDateTime getDateModification() { return dateModification; }
    public void setDateModification(LocalDateTime dateModification) { this.dateModification = dateModification; }
    public String getCreeParUserId() { return creeParUserId; }
    public void setCreeParUserId(String creeParUserId) { this.creeParUserId = creeParUserId; }
    public String getModifieParUserId() { return modifieParUserId; }
    public void setModifieParUserId(String modifieParUserId) { this.modifieParUserId = modifieParUserId; }
    public Integer getVersion() { return version; }
    public void setVersion(Integer version) { this.version = version; }

    public String getUnitSystem() { return unitSystem; }
    public void setUnitSystem(String unitSystem) { this.unitSystem = unitSystem; }
    public Integer getPricingSchemaVersion() { return pricingSchemaVersion; }
    public void setPricingSchemaVersion(Integer pricingSchemaVersion) { this.pricingSchemaVersion = pricingSchemaVersion; }
    public Integer getUnitPricingSchemaVersion() { return unitPricingSchemaVersion; }
    public void setUnitPricingSchemaVersion(Integer unitPricingSchemaVersion) { this.unitPricingSchemaVersion = unitPricingSchemaVersion; }
    public Long getPrixAchatMinor() { return prixAchatMinor; }
    public void setPrixAchatMinor(Long prixAchatMinor) { this.prixAchatMinor = prixAchatMinor; }
    public String getPrixAchatCurrency() { return prixAchatCurrency; }
    public void setPrixAchatCurrency(String prixAchatCurrency) { this.prixAchatCurrency = prixAchatCurrency; }
    public Integer getPrixAchatScale() { return prixAchatScale; }
    public void setPrixAchatScale(Integer prixAchatScale) { this.prixAchatScale = prixAchatScale; }
    public String getPrixAchatBasis() { return prixAchatBasis; }
    public void setPrixAchatBasis(String prixAchatBasis) { this.prixAchatBasis = prixAchatBasis; }
    public String getPrixAchatScalePolicy() { return prixAchatScalePolicy; }
    public void setPrixAchatScalePolicy(String prixAchatScalePolicy) { this.prixAchatScalePolicy = prixAchatScalePolicy; }
    public Long getPrixVenteMinor() { return prixVenteMinor; }
    public void setPrixVenteMinor(Long prixVenteMinor) { this.prixVenteMinor = prixVenteMinor; }
    public String getPrixVenteCurrency() { return prixVenteCurrency; }
    public void setPrixVenteCurrency(String prixVenteCurrency) { this.prixVenteCurrency = prixVenteCurrency; }
    public Integer getPrixVenteScale() { return prixVenteScale; }
    public void setPrixVenteScale(Integer prixVenteScale) { this.prixVenteScale = prixVenteScale; }
    public String getPrixVenteBasis() { return prixVenteBasis; }
    public void setPrixVenteBasis(String prixVenteBasis) { this.prixVenteBasis = prixVenteBasis; }
    public String getPrixVenteScalePolicy() { return prixVenteScalePolicy; }
    public void setPrixVenteScalePolicy(String prixVenteScalePolicy) { this.prixVenteScalePolicy = prixVenteScalePolicy; }

    @PrePersist
    void initializePricingSchemaVersion() {
        if (pricingSchemaVersion == null) pricingSchemaVersion = 1;
        if (unitPricingSchemaVersion == null) unitPricingSchemaVersion = 1;
    }
}
