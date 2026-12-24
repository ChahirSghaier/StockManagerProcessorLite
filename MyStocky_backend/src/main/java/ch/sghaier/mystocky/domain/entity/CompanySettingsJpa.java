package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "company_settings")
public class CompanySettingsJpa {

    @Id
    private String id;

    @Column(nullable = false)
    private String companyName;

    private String storeName;
    private String address;
    private String phone;
    private String email;
    private Double vatRate;
    private String currency;
    private Integer currencyDecimals;
    private String country;

    @Column(name = "fiscal_country")
    private String fiscalCountry;

    private String language;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public CompanySettingsJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public String getCompanyName() { return companyName; }
    public void setCompanyName(String companyName) { this.companyName = companyName; }
    public String getStoreName() { return storeName; }
    public void setStoreName(String storeName) { this.storeName = storeName; }
    public String getAddress() { return address; }
    public void setAddress(String address) { this.address = address; }
    public String getPhone() { return phone; }
    public void setPhone(String phone) { this.phone = phone; }
    public String getEmail() { return email; }
    public void setEmail(String email) { this.email = email; }
    public Double getVatRate() { return vatRate; }
    public void setVatRate(Double vatRate) { this.vatRate = vatRate; }
    public String getCurrency() { return currency; }
    public void setCurrency(String currency) { this.currency = currency; }
    public Integer getCurrencyDecimals() { return currencyDecimals; }
    public void setCurrencyDecimals(Integer currencyDecimals) { this.currencyDecimals = currencyDecimals; }
    public String getCountry() { return country; }
    public void setCountry(String country) { this.country = country; }
    public String getFiscalCountry() { return fiscalCountry; }
    public void setFiscalCountry(String fiscalCountry) { this.fiscalCountry = fiscalCountry; }
    public String getLanguage() { return language; }
    public void setLanguage(String language) { this.language = language; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
