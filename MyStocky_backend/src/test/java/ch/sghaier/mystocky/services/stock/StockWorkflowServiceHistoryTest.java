package ch.sghaier.mystocky.services.stock;

import ch.sghaier.mystocky.domain.entity.ProductJpa;
import ch.sghaier.mystocky.domain.entity.StockLocationJpa;
import ch.sghaier.mystocky.domain.entity.StockMovementJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaStockMovementRepository;
import ch.sghaier.mystocky.dto.stock.StockHistoryResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;

import java.time.LocalDateTime;
import java.util.List;

import static org.junit.jupiter.api.Assertions.assertEquals;
import static org.junit.jupiter.api.Assertions.assertNotNull;
import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.nullable;
import static org.mockito.Mockito.mock;
import static org.mockito.Mockito.when;

class StockWorkflowServiceHistoryTest {

    @Test
    void history_withoutLocationCode_shouldNotThrowNpeInIntentLog() {
        CurrentUserProvider userProvider = mock(CurrentUserProvider.class);
        when(userProvider.getCurrentUserId()).thenReturn("tester-1");

        IntentLogService intentLogService = mock(IntentLogService.class);

        JpaStockMovementRepository repository = mock(JpaStockMovementRepository.class);
        when(repository.findByProduct_Id(any(String.class), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(new org.springframework.data.domain.PageImpl<>(List.of()));

        StockWorkflowService service = new StockWorkflowService(
                userProvider, intentLogService, new ObjectMapper(), repository);

        StockHistoryResponse response = service.history(
                "PROD-HIST-1", null, null, null, null, 50, 0);

        assertNotNull(response);
        assertEquals(true, response.success());
    }

    @Test
    void history_withoutAnyFilter_shouldThrowIllegalArgument() {
        CurrentUserProvider userProvider = mock(CurrentUserProvider.class);
        when(userProvider.getCurrentUserId()).thenReturn("tester-1");

        StockWorkflowService service = new StockWorkflowService(
                userProvider, mock(IntentLogService.class), new ObjectMapper(), mock(JpaStockMovementRepository.class));

        assertThrows(RuntimeException.class, () ->
                service.history(null, null, null, null, null, 50, 0));
    }

    @Test
    void history_withLocationCode_shouldReturnMappedMovements() {
        CurrentUserProvider userProvider = mock(CurrentUserProvider.class);
        when(userProvider.getCurrentUserId()).thenReturn("tester-1");

        JpaStockMovementRepository repository = mock(JpaStockMovementRepository.class);

        StockLocationJpa from = new StockLocationJpa();
        from.setCode("LOC-X");
        StockLocationJpa to = new StockLocationJpa();
        to.setCode("LOC-X");

        ProductJpa product = new ProductJpa();
        product.setId("PROD-1");

        StockMovementJpa movement = new StockMovementJpa();
        movement.setId("M-1");
        movement.setProduct(product);
        movement.setFromLocation(from);
        movement.setToLocation(to);
        movement.setType("ENTRY");
        movement.setQuantite(10.0);
        movement.setUnitCode("piece");
        movement.setReferenceNumber("reception");
        movement.setReferenceId("REF-1");
        movement.setTimestamp(LocalDateTime.of(2026, 1, 1, 10, 0));

        org.springframework.data.domain.Page<StockMovementJpa> page =
                new org.springframework.data.domain.PageImpl<>(List.of(movement));

        when(repository.findByLocationCodePaginated(
                any(String.class),
                nullable(LocalDateTime.class),
                nullable(LocalDateTime.class),
                any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(page);

        StockWorkflowService service = new StockWorkflowService(
                userProvider, mock(IntentLogService.class), new ObjectMapper(), repository);

        StockHistoryResponse response = service.history(
                null, "LOC-X", null, null, null, 50, 0);

        assertNotNull(response);
        assertEquals(true, response.success());
        assertEquals(1, response.total());
        assertEquals(1, response.movements().size());
        assertEquals("M-1", response.movements().get(0).movementId());
        assertEquals("LOC-X", response.movements().get(0).locationCode());
        assertEquals("ENTRY", response.movements().get(0).type());
        assertEquals(10.0, response.movements().get(0).quantity());
    }

    @Test
    void history_withProductId_shouldReturnMappedMovements() {
        CurrentUserProvider userProvider = mock(CurrentUserProvider.class);
        when(userProvider.getCurrentUserId()).thenReturn("tester-1");

        JpaStockMovementRepository repository = mock(JpaStockMovementRepository.class);

        ProductJpa product = new ProductJpa();
        product.setId("PROD-2");

        StockMovementJpa movement = new StockMovementJpa();
        movement.setId("M-2");
        movement.setProduct(product);
        movement.setType("EXIT");
        movement.setQuantite(-3.0);
        movement.setUnitCode("piece");

        org.springframework.data.domain.Page<StockMovementJpa> page =
                new org.springframework.data.domain.PageImpl<>(List.of(movement));

        when(repository.findByProduct_Id(eq("PROD-2"), any(org.springframework.data.domain.Pageable.class)))
                .thenReturn(page);

        StockWorkflowService service = new StockWorkflowService(
                userProvider, mock(IntentLogService.class), new ObjectMapper(), repository);

        StockHistoryResponse response = service.history(
                "PROD-2", null, null, null, null, 50, 0);

        assertNotNull(response);
        assertEquals(true, response.success());
        assertEquals(1, response.total());
        assertEquals("M-2", response.movements().get(0).movementId());
        assertEquals("EXIT", response.movements().get(0).type());
    }
}