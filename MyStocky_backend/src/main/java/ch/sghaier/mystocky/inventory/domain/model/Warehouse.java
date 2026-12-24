package ch.sghaier.mystocky.inventory.domain.model;

import ch.sghaier.mystocky.inventory.domain.enums.WarehouseType;

public class Warehouse {
    private final String code;
    private final String label;
    private final WarehouseType type;
    private final boolean active;
    private final String parentCode;
    private final int displayOrder;

    public Warehouse(String code, String label, WarehouseType type, boolean active, String parentCode, int displayOrder) {
        this.code = code;
        this.label = label;
        this.type = type;
        this.active = active;
        this.parentCode = parentCode;
        this.displayOrder = displayOrder;
    }

    public String getCode() { return code; }
    public String getLabel() { return label; }
    public WarehouseType getType() { return type; }
    public boolean isActive() { return active; }
    public String getParentCode() { return parentCode; }
    public int getDisplayOrder() { return displayOrder; }
}
