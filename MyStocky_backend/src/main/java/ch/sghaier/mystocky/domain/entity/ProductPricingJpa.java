package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.io.Serializable;

@Entity
@Table(name = "product_pricing")
public class ProductPricingJpa {

    @Id
    private String productId;

    @OneToOne(fetch = FetchType.LAZY)
    @MapsId
    @JoinColumn(name = "product_id", foreignKey = @ForeignKey(name = "fk_product_pricing_product"))
    private ProductJpa product;

    private Double prixVente;
    private Double prixAchat;
    private Double tauxTva;
    private Boolean tvaApplicable;

    public ProductPricingJpa() {}

    public String getProductId() { return product != null ? product.getId() : productId; }
    public ProductJpa getProduct() { return product; }
    public void setProduct(ProductJpa product) { this.product = product; }
    public Double getPrixVente() { return prixVente; }
    public void setPrixVente(Double prixVente) { this.prixVente = prixVente; }
    public Double getPrixAchat() { return prixAchat; }
    public void setPrixAchat(Double prixAchat) { this.prixAchat = prixAchat; }
    public Double getTauxTva() { return tauxTva; }
    public void setTauxTva(Double tauxTva) { this.tauxTva = tauxTva; }
    public Boolean getTvaApplicable() { return tvaApplicable; }
    public void setTvaApplicable(Boolean tvaApplicable) { this.tvaApplicable = tvaApplicable; }
}
