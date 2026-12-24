package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;

import java.math.BigDecimal;

/**
 * Typed replacement for the legacy Map<String, Object> configuration
 * stored in PosCashRegister. All keys are known and fixed.
 */
@Embeddable
public class RegisterConfiguration {

    @Column(name = "cfg_require_open_session_cash_payment")
    private Boolean requireOpenSessionForCashPayment;

    @Column(name = "cfg_require_admin_approval_open_session")
    private Boolean requireAdminApprovalToOpenSession;

    @Column(name = "cfg_default_opening_cash", precision = 19, scale = 4)
    private BigDecimal defaultOpeningCash;

    @Column(name = "cfg_allow_negative_variance")
    private Boolean allowNegativeVariance;

    @Column(name = "cfg_max_allowed_variance", precision = 19, scale = 4)
    private BigDecimal maxAllowedVariance;

    @Column(name = "cfg_auto_sync_enabled")
    private Boolean autoSyncEnabled;

    @Column(name = "cfg_sync_interval_seconds")
    private Integer syncIntervalSeconds;

    @Column(name = "cfg_printer_enabled")
    private Boolean printerEnabled;

    @Column(name = "cfg_printer_host")
    private String printerHost;

    @Column(name = "cfg_printer_port")
    private Integer printerPort;

    @Column(name = "cfg_printer_paper_width")
    private Integer printerPaperWidthMm;

    @Column(name = "cfg_currency")
    private String currency;

    @Column(name = "cfg_require_admin_approval_override")
    private Boolean requireAdminApprovalOverride;

    @Column(name = "cfg_default_opening_amount", precision = 19, scale = 4)
    private BigDecimal defaultOpeningAmount;

    public RegisterConfiguration() {}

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

    public Boolean getRequireAdminApprovalOverride() { return requireAdminApprovalOverride; }
    public void setRequireAdminApprovalOverride(Boolean v) { this.requireAdminApprovalOverride = v; }

    public BigDecimal getDefaultOpeningAmount() { return defaultOpeningAmount; }
    public void setDefaultOpeningAmount(BigDecimal v) { this.defaultOpeningAmount = v; }
}
