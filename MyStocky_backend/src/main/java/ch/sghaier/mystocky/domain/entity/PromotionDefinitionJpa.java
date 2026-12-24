package ch.sghaier.mystocky.domain.entity;

import jakarta.persistence.*;
import java.time.LocalDateTime;

@Entity
@Table(name = "promotion_definitions")
public class PromotionDefinitionJpa {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(nullable = false)
    private String name;

    @Column(columnDefinition = "TEXT")
    private String description;

    @Column(nullable = false)
    private Boolean active;

    private Integer priority;
    private String conditionType;

    @Column(columnDefinition = "TEXT")
    private String conditionConfig;

    @Column(columnDefinition = "TEXT")
    private String eligibleSegments;

    @Column(columnDefinition = "TEXT")
    private String eligibleLoyaltyLevels;

    private String effectType;

    @Column(columnDefinition = "TEXT")
    private String effectConfig;

    private LocalDateTime startDate;
    private LocalDateTime endDate;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public PromotionDefinitionJpa() {}

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getDescription() { return description; }
    public void setDescription(String description) { this.description = description; }
    public Boolean getActive() { return active; }
    public void setActive(Boolean active) { this.active = active; }
    public Integer getPriority() { return priority; }
    public void setPriority(Integer priority) { this.priority = priority; }
    public String getConditionType() { return conditionType; }
    public void setConditionType(String conditionType) { this.conditionType = conditionType; }
    public String getConditionConfig() { return conditionConfig; }
    public void setConditionConfig(String conditionConfig) { this.conditionConfig = conditionConfig; }
    public String getEligibleSegments() { return eligibleSegments; }
    public void setEligibleSegments(String eligibleSegments) { this.eligibleSegments = eligibleSegments; }
    public String getEligibleLoyaltyLevels() { return eligibleLoyaltyLevels; }
    public void setEligibleLoyaltyLevels(String eligibleLoyaltyLevels) { this.eligibleLoyaltyLevels = eligibleLoyaltyLevels; }
    public String getEffectType() { return effectType; }
    public void setEffectType(String effectType) { this.effectType = effectType; }
    public String getEffectConfig() { return effectConfig; }
    public void setEffectConfig(String effectConfig) { this.effectConfig = effectConfig; }
    public LocalDateTime getStartDate() { return startDate; }
    public void setStartDate(LocalDateTime startDate) { this.startDate = startDate; }
    public LocalDateTime getEndDate() { return endDate; }
    public void setEndDate(LocalDateTime endDate) { this.endDate = endDate; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
