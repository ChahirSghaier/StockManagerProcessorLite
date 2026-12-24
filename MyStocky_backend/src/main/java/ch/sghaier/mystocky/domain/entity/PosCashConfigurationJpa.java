package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@Entity
@Table(name = "pos_cash_configuration")
public class PosCashConfigurationJpa {

    public static final String DEFAULT_ID = "default";

    @Id
    private String id;

    private Boolean requireOpenSessionForCashPayment;
    private Boolean requireAdminApprovalToOpenSession;

    @Column(precision = 19, scale = 4)
    private BigDecimal defaultOpeningCash;

    private Boolean allowNegativeVariance;

    @Column(precision = 19, scale = 4)
    private BigDecimal maxAllowedVariance;

    private Boolean autoSyncEnabled;
    private Integer syncIntervalSeconds;

    private Boolean autoApproveCashSession;

    @Column(precision = 19, scale = 4)
    private BigDecimal defaultOpeningAmount;

    private Boolean printerEnabled;
    private String printerHost;
    private Integer printerPort;
    private Integer printerPaperWidthMm;

    private String currency;
    private LocalDateTime updatedAt;
    private String updatedBy;

    public PosCashConfigurationJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public Boolean getRequireOpenSessionForCashPayment() { return requireOpenSessionForCashPayment; }
    public void setRequireOpenSessionForCashPayment(Boolean v) { this.requireOpenSessionForCashPayment = v; }

    public Boolean getRequireAdminApprovalToOpenSession() { return requireAdminApprovalToOpenSession; }
    public void setRequireAdminApprovalToOpenSession(Boolean v) { this.requireAdminApprovalToOpenSession = v; }

    public BigDecimal getDefaultOpeningCash() { return defaultOpeningCash; }
    public void setDefaultOpeningCash(BigDecimal v) { this.defaultOpeningCash = v; }

    public Boolean getAllowNegativeVariance() { return allowNegativeVariance; }
    public void setAllowNegativeVariance(Boolean v) { this.allowNegativeVariance = v; }

    public BigDecimal getMaxAllowedVariance() { return maxAllowedVariance; }
    public void setMaxAllowedVariance(BigDecimal v) { this.maxAllowedVariance = v; }

    public Boolean getAutoSyncEnabled() { return autoSyncEnabled; }
    public void setAutoSyncEnabled(Boolean v) { this.autoSyncEnabled = v; }

    public Integer getSyncIntervalSeconds() { return syncIntervalSeconds; }
    public void setSyncIntervalSeconds(Integer v) { this.syncIntervalSeconds = v; }

    public Boolean getAutoApproveCashSession() { return autoApproveCashSession; }
    public void setAutoApproveCashSession(Boolean v) { this.autoApproveCashSession = v; }

    public BigDecimal getDefaultOpeningAmount() { return defaultOpeningAmount; }
    public void setDefaultOpeningAmount(BigDecimal v) { this.defaultOpeningAmount = v; }

    public Boolean getPrinterEnabled() { return printerEnabled; }
    public void setPrinterEnabled(Boolean v) { this.printerEnabled = v; }

    public String getPrinterHost() { return printerHost; }
    public void setPrinterHost(String v) { this.printerHost = v; }

    public Integer getPrinterPort() { return printerPort; }
    public void setPrinterPort(Integer v) { this.printerPort = v; }

    public Integer getPrinterPaperWidthMm() { return printerPaperWidthMm; }
    public void setPrinterPaperWidthMm(Integer v) { this.printerPaperWidthMm = v; }

    public String getCurrency() { return currency; }
    public void setCurrency(String v) { this.currency = v; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime v) { this.updatedAt = v; }

    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String v) { this.updatedBy = v; }
}
