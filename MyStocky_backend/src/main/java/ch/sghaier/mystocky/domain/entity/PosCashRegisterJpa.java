package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.Column;
import jakarta.persistence.Embedded;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Index;
import jakarta.persistence.Table;

import java.time.LocalDateTime;

@Entity
@Table(name = "pos_cash_registers", indexes = {
    @Index(name = "idx_register_code", columnList = "code", unique = true),
    @Index(name = "idx_register_status", columnList = "status"),
    @Index(name = "idx_register_site", columnList = "siteId")
})
public class PosCashRegisterJpa {

    public static final String STATUS_ACTIVE = "ACTIVE";
    public static final String STATUS_BLOCKED = "BLOCKED";
    public static final String STATUS_ARCHIVED = "ARCHIVED";

    @Id
    private String id;

    @Column(nullable = false, unique = true)
    private String code;

    private String name;
    private String siteId;
    private String status;
    private String deviceType;
    private String assignedUserId;

    private Boolean requireAdminApprovalOverride;

    @Embedded
    private RegisterConfiguration configuration;

    private String activeSessionId;
    private String activeUserId;
    private String activeSessionStatus;
    private LocalDateTime activeSessionOpenedAt;

    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;
    private String updatedBy;

    public PosCashRegisterJpa() {}

    public String getId() { return id; }
    public void setId(String id) { this.id = id; }

    public String getCode() { return code; }
    public void setCode(String code) { this.code = code; }

    public String getName() { return name; }
    public void setName(String name) { this.name = name; }

    public String getSiteId() { return siteId; }
    public void setSiteId(String siteId) { this.siteId = siteId; }

    public String getStatus() { return status; }
    public void setStatus(String status) { this.status = status; }

    public String getDeviceType() { return deviceType; }
    public void setDeviceType(String deviceType) { this.deviceType = deviceType; }

    public String getAssignedUserId() { return assignedUserId; }
    public void setAssignedUserId(String assignedUserId) { this.assignedUserId = assignedUserId; }

    public Boolean getRequireAdminApprovalOverride() { return requireAdminApprovalOverride; }
    public void setRequireAdminApprovalOverride(Boolean v) { this.requireAdminApprovalOverride = v; }

    public RegisterConfiguration getConfiguration() { return configuration; }
    public void setConfiguration(RegisterConfiguration configuration) { this.configuration = configuration; }

    public String getActiveSessionId() { return activeSessionId; }
    public void setActiveSessionId(String v) { this.activeSessionId = v; }

    public String getActiveUserId() { return activeUserId; }
    public void setActiveUserId(String v) { this.activeUserId = v; }

    public String getActiveSessionStatus() { return activeSessionStatus; }
    public void setActiveSessionStatus(String v) { this.activeSessionStatus = v; }

    public LocalDateTime getActiveSessionOpenedAt() { return activeSessionOpenedAt; }
    public void setActiveSessionOpenedAt(LocalDateTime v) { this.activeSessionOpenedAt = v; }

    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }

    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }

    public String getUpdatedBy() { return updatedBy; }
    public void setUpdatedBy(String updatedBy) { this.updatedBy = updatedBy; }
}
