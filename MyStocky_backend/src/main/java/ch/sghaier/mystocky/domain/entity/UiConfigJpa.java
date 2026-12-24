package ch.sghaier.mystocky.domain.entity;

import com.fasterxml.jackson.core.type.TypeReference;
import com.fasterxml.jackson.databind.ObjectMapper;
import jakarta.persistence.Column;
import jakarta.persistence.Embeddable;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.List;

@Entity
@Table(name = "ui_config")
public class UiConfigJpa {

    public static final String DEFAULT_ID = "default";

    @Id
    private String id;

    private Boolean darkModeEnabled;

    @Embedded
    private AgentModulesConfigJpa agentModules;

    @Embedded
    private EnterpriseSignatureConfigJpa enterpriseSignature;

    @Column(length = 2000)
    private String stockLocationCodesJson;

    private LocalDateTime updatedAt;
    private String updatedBy;

    public UiConfigJpa() {}

    @Embeddable
    public static class AgentModulesConfigJpa {
        private Boolean stockEntry;
        private Boolean productInput;
        private Boolean productsList;
        private Boolean invoiceUpload;
        private Boolean createFacture;
        private Boolean paymentApproval;
        private Boolean invoiceView;

        public AgentModulesConfigJpa() {}

        public AgentModulesConfigJpa(Boolean stockEntry, Boolean productInput, Boolean productsList, Boolean invoiceUpload, Boolean createFacture, Boolean paymentApproval, Boolean invoiceView) {
            this.stockEntry = stockEntry;
            this.productInput = productInput;
            this.productsList = productsList;
            this.invoiceUpload = invoiceUpload;
            this.createFacture = createFacture;
            this.paymentApproval = paymentApproval;
            this.invoiceView = invoiceView;
        }

        public Boolean getStockEntry() { return stockEntry; }
        public void setStockEntry(Boolean stockEntry) { this.stockEntry = stockEntry; }
        public Boolean getProductInput() { return productInput; }
        public void setProductInput(Boolean productInput) { this.productInput = productInput; }
        public Boolean getProductsList() { return productsList; }
        public void setProductsList(Boolean productsList) { this.productsList = productsList; }
        public Boolean getInvoiceUpload() { return invoiceUpload; }
        public void setInvoiceUpload(Boolean invoiceUpload) { this.invoiceUpload = invoiceUpload; }
        public Boolean getCreateFacture() { return createFacture; }
        public void setCreateFacture(Boolean createFacture) { this.createFacture = createFacture; }
        public Boolean getPaymentApproval() { return paymentApproval; }
        public void setPaymentApproval(Boolean paymentApproval) { this.paymentApproval = paymentApproval; }
        public Boolean getInvoiceView() { return invoiceView; }
        public void setInvoiceView(Boolean invoiceView) { this.invoiceView = invoiceView; }

        public static AgentModulesConfigJpa defaults() {
            return new AgentModulesConfigJpa(true, true, true, true, true, true, true);
        }
    }

    @Embeddable
    public static class EnterpriseSignatureConfigJpa {
        private Boolean enabled;
        private String signerName;
        private String signerRole;
        @Column(length = 5000)
        private String stampImageBase64;
        private String stampImageMimeType;
        private Integer stampRenderWidthPx;
        private Boolean digitalSignatureEnabled;
        private String digitalSignatureProvider;
        private String digitalCertificateAlias;

        public EnterpriseSignatureConfigJpa() {}

        public EnterpriseSignatureConfigJpa(Boolean enabled, String signerName, String signerRole, String stampImageBase64, String stampImageMimeType, Integer stampRenderWidthPx, Boolean digitalSignatureEnabled, String digitalSignatureProvider, String digitalCertificateAlias) {
            this.enabled = enabled;
            this.signerName = signerName;
            this.signerRole = signerRole;
            this.stampImageBase64 = stampImageBase64;
            this.stampImageMimeType = stampImageMimeType;
            this.stampRenderWidthPx = stampRenderWidthPx;
            this.digitalSignatureEnabled = digitalSignatureEnabled;
            this.digitalSignatureProvider = digitalSignatureProvider;
            this.digitalCertificateAlias = digitalCertificateAlias;
        }

        public Boolean getEnabled() { return enabled; }
        public void setEnabled(Boolean enabled) { this.enabled = enabled; }
        public String getSignerName() { return signerName; }
        public void setSignerName(String signerName) { this.signerName = signerName; }
        public String getSignerRole() { return signerRole; }
        public void setSignerRole(String signerRole) { this.signerRole = signerRole; }
        public String getStampImageBase64() { return stampImageBase64; }
        public void setStampImageBase64(String stampImageBase64) { this.stampImageBase64 = stampImageBase64; }
        public String getStampImageMimeType() { return stampImageMimeType; }
        public void setStampImageMimeType(String stampImageMimeType) { this.stampImageMimeType = stampImageMimeType; }
        public Integer getStampRenderWidthPx() { return stampRenderWidthPx; }
        public void setStampRenderWidthPx(Integer stampRenderWidthPx) { this.stampRenderWidthPx = stampRenderWidthPx; }
        public Boolean getDigitalSignatureEnabled() { return digitalSignatureEnabled; }
        public void setDigitalSignatureEnabled(Boolean digitalSignatureEnabled) { this.digitalSignatureEnabled = digitalSignatureEnabled; }
        public String getDigitalSignatureProvider() { return digitalSignatureProvider; }
        public void setDigitalSignatureProvider(String digitalSignatureProvider) { this.digitalSignatureProvider = digitalSignatureProvider; }
        public String getDigitalCertificateAlias() { return digitalCertificateAlias; }
        public void setDigitalCertificateAlias(String digitalCertificateAlias) { this.digitalCertificateAlias = digitalCertificateAlias; }

        public static EnterpriseSignatureConfigJpa defaults() {
            return new EnterpriseSignatureConfigJpa(true, "Direction", "Cachet entreprise", null, "image/png", 110, false, "TUNTRUST", null);
        }
    }

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }
    public Boolean getDarkModeEnabled() { return darkModeEnabled; }
    public void setDarkModeEnabled(Boolean darkModeEnabled) { this.darkModeEnabled = darkModeEnabled; }
    public AgentModulesConfigJpa getAgentModules() { return agentModules; }
    public void setAgentModules(AgentModulesConfigJpa agentModules) { this.agentModules = agentModules; }
    public EnterpriseSignatureConfigJpa getEnterpriseSignature() { return enterpriseSignature; }
    public void setEnterpriseSignature(EnterpriseSignatureConfigJpa enterpriseSignature) { this.enterpriseSignature = enterpriseSignature; }
    public String getStockLocationCodesJson() { return stockLocationCodesJson; }
    public void setStockLocationCodesJson(String stockLocationCodesJson) { this.stockLocationCodesJson = stockLocationCodesJson; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }

    public List<String> getStockLocationCodes() {
        if (stockLocationCodesJson == null || stockLocationCodesJson.isBlank()) {
            return new ArrayList<>();
        }
        try {
            ObjectMapper mapper = new ObjectMapper();
            return mapper.readValue(stockLocationCodesJson, new TypeReference<List<String>>() {});
        } catch (Exception e) {
            return new ArrayList<>();
        }
    }

    public void setStockLocationCodes(List<String> codes) {
        if (codes == null) {
            this.stockLocationCodesJson = null;
            return;
        }
        try {
            ObjectMapper mapper = new ObjectMapper();
            this.stockLocationCodesJson = mapper.writeValueAsString(codes);
        } catch (Exception e) {
            this.stockLocationCodesJson = "[]";
        }
    }
}
