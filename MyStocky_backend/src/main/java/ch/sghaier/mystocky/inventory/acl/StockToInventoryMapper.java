package ch.sghaier.mystocky.inventory.acl;

import ch.sghaier.mystocky.domain.entity.StockBalanceJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.dto.stock.StockMovementCommand;
import ch.sghaier.mystocky.entities.stock.MovementType;
import ch.sghaier.mystocky.entities.stock.OriginType;
import ch.sghaier.mystocky.inventory.domain.enums.WarehouseType;
import ch.sghaier.mystocky.inventory.domain.model.StockItem;
import ch.sghaier.mystocky.inventory.domain.model.StockMovement;
import ch.sghaier.mystocky.inventory.domain.model.Warehouse;
import org.springframework.stereotype.Component;
import java.time.LocalDateTime;

@Component
public class StockToInventoryMapper {

    public Warehouse toWarehouseFromLocation(StockLocationJpa jpa) {
        if (jpa == null) return null;
        return new Warehouse(
            jpa.getCode(),
            jpa.getLabel(),
            mapWarehouseType(jpa.getType()),
            Boolean.TRUE.equals(jpa.getActive()),
            jpa.getParent() != null ? jpa.getParent().getCode() : null,
            jpa.getDisplayOrder() != null ? jpa.getDisplayOrder() : 0
        );
    }

    public StockItem toStockItem(StockBalanceJpa jpa) {
        if (jpa == null) return null;
        return new StockItem(
            jpa.getProductId(),
            jpa.getLocation() != null ? jpa.getLocation().getCode() : null,
            null,
            null,
            jpa.getCurrentQuantity() != null ? jpa.getCurrentQuantity() : 0.0,
            jpa.getLastMovementTimestamp()
        );
    }

    public StockMovement toStockMovement(StockMovementCommand legacy) {
        if (legacy == null) return null;
        return new StockMovement(
            legacy.getId(),
            legacy.getProduitId(),
            legacy.getSku(),
            legacy.getUnite(),
            legacy.getUnitCode(),
            legacy.getLocalisationSource(),
            legacy.getLocalisationDestination(),
            legacy.getQuantite() != null ? legacy.getQuantite().doubleValue() : 0.0,
            mapMovementType(legacy.getType()),
            mapOriginType(legacy.getOriginType()),
            legacy.getOriginId(),
            legacy.getReferenceId(),
            legacy.getReferenceNumber(),
            legacy.getNotes(),
            legacy.getIdempotencyKey(),
            legacy.getTimestamp() != null ? legacy.getTimestamp() : LocalDateTime.now(),
            legacy.getUserId()
        );
    }

    private WarehouseType mapWarehouseType(ch.sghaier.mystocky.domain.location.LocationType type) {
        if (type == null) return WarehouseType.WAREHOUSE;
        try { return WarehouseType.valueOf(type.name()); }
        catch (IllegalArgumentException e) { return WarehouseType.WAREHOUSE; }
    }

    private ch.sghaier.mystocky.inventory.domain.enums.MovementType mapMovementType(MovementType type) {
        if (type == null) return ch.sghaier.mystocky.inventory.domain.enums.MovementType.ADJUSTMENT;
        return switch (type) {
            case IN, PURCHASE_IN, SALE_IN, STOCK_IN, RETURN_IN -> ch.sghaier.mystocky.inventory.domain.enums.MovementType.IN;
            case OUT, PURCHASE_OUT, SALE_OUT, STOCK_OUT, RETURN_OUT -> ch.sghaier.mystocky.inventory.domain.enums.MovementType.OUT;
            case INITIALIZATION -> ch.sghaier.mystocky.inventory.domain.enums.MovementType.INITIALIZATION;
            case TRANSFER, TRANSFER_IN, TRANSFER_OUT -> ch.sghaier.mystocky.inventory.domain.enums.MovementType.TRANSFER;
            case ADJUSTMENT, ADJUSTMENT_IN, ADJUSTMENT_OUT -> ch.sghaier.mystocky.inventory.domain.enums.MovementType.ADJUSTMENT;
        };
    }

    private ch.sghaier.mystocky.inventory.domain.enums.OriginType mapOriginType(OriginType type) {
        if (type == null) return ch.sghaier.mystocky.inventory.domain.enums.OriginType.UNKNOWN;
        try { return ch.sghaier.mystocky.inventory.domain.enums.OriginType.valueOf(type.name()); }
        catch (IllegalArgumentException e) { return ch.sghaier.mystocky.inventory.domain.enums.OriginType.UNKNOWN; }
    }
}
