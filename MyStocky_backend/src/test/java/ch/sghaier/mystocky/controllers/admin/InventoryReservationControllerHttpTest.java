package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.inventory.api.dto.CreateReservationRequest;
import ch.sghaier.mystocky.inventory.application.reservation.CreateReservationCommand;
import ch.sghaier.mystocky.inventory.application.reservation.InventoryReservationUseCase;
import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationStatus;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationAvailabilityService;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationFilter;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyString;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = InventoryReservationController.class)
@AutoConfigureMockMvc(addFilters = false)
class InventoryReservationControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ReservationService reservationService;
    @MockBean
    private ReservationAvailabilityService availabilityService;
    @MockBean
    private InventoryReservationUseCase reservationUseCase;
    @MockBean
    private IntentLogService intentLogService;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private static final String NONEXISTENT_ID = UUID.randomUUID().toString();

    private Reservation createActiveReservation() {
        return new Reservation(
            ReservationId.generate(), "prod-1", "piece", "WH-01",
            10.0, Instant.now().plusSeconds(3600), "ORDER", "ord-001");
    }

    private Reservation createReservation(String productId, String unit, String location,
                                           double qty, ReservationStatus status) {
        return Reservation.reconstruct(
            ReservationId.generate(), productId, unit, location,
            qty, status, Instant.parse("2026-07-01T10:00:00Z"),
            Instant.now().plusSeconds(3600), "ORDER", "ord-" + productId);
    }

    // --- POST /api/admin/inventory/reservations ---

    @Test
    void create_shouldReturn201() throws Exception {
        Reservation r = createActiveReservation();
        when(reservationUseCase.create(any(CreateReservationCommand.class))).thenReturn(r);

        CreateReservationRequest request = new CreateReservationRequest(
            "prod-1", "piece", "WH-01", 10.0,
            3600L, "ORDER", "ord-001");

        mockMvc.perform(post("/api/admin/inventory/reservations")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isCreated())
            .andExpect(jsonPath("$.productId").value("prod-1"))
            .andExpect(jsonPath("$.unit").value("piece"))
            .andExpect(jsonPath("$.quantity").value(10.0))
            .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void create_shouldReturn400_whenQuantityExceedsAvailable() throws Exception {
        when(reservationUseCase.create(any(CreateReservationCommand.class)))
            .thenThrow(new IllegalArgumentException(
                "Insufficient available quantity: requested 100.0, available 10.0"));

        CreateReservationRequest request = new CreateReservationRequest(
            "prod-1", "piece", "WH-01", 100.0,
            3600L, "ORDER", "ord-001");

        mockMvc.perform(post("/api/admin/inventory/reservations")
                .contentType(MediaType.APPLICATION_JSON)
                .content(objectMapper.writeValueAsString(request)))
            .andExpect(status().isBadRequest());
    }

    // --- POST /api/admin/inventory/reservations/{id}/cancel ---

    @Test
    void cancel_shouldReturn200() throws Exception {
        ReservationId id = ReservationId.generate();
        Reservation cancelled = Reservation.reconstruct(
            id, "prod-1", "piece", "WH-01",
            10.0, ReservationStatus.CANCELLED,
            Instant.now(), Instant.now().plusSeconds(3600), "ORDER", "ord-001");
        when(reservationUseCase.cancel(id.toString())).thenReturn(cancelled);

        mockMvc.perform(post("/api/admin/inventory/reservations/{id}/cancel", id.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CANCELLED"));
    }

    @Test
    void cancel_shouldReturn404_whenNotFound() throws Exception {
        when(reservationUseCase.cancel(NONEXISTENT_ID))
            .thenThrow(new IllegalArgumentException("Reservation not found: " + NONEXISTENT_ID));

        mockMvc.perform(post("/api/admin/inventory/reservations/{id}/cancel", NONEXISTENT_ID))
            .andExpect(status().isBadRequest());
    }

    // --- POST /api/admin/inventory/reservations/{id}/consume ---

    @Test
    void consume_shouldReturn200() throws Exception {
        ReservationId id = ReservationId.generate();
        Reservation consumed = Reservation.reconstruct(
            id, "prod-1", "piece", "WH-01",
            10.0, ReservationStatus.CONSUMED,
            Instant.now(), Instant.now().plusSeconds(3600), "ORDER", "ord-001");
        when(reservationUseCase.consume(id.toString())).thenReturn(consumed);

        mockMvc.perform(post("/api/admin/inventory/reservations/{id}/consume", id.toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.status").value("CONSUMED"));
    }

    // --- GET /api/admin/inventory/reservations/{id} ---

    @Test
    void getById_shouldReturn200() throws Exception {
        Reservation r = createActiveReservation();
        when(reservationService.getReservation(any())).thenReturn(r);

        mockMvc.perform(get("/api/admin/inventory/reservations/{id}", r.id().toString()))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.productId").value("prod-1"))
            .andExpect(jsonPath("$.status").value("ACTIVE"));
    }

    @Test
    void getById_shouldReturn404_whenNotFound() throws Exception {
        when(reservationService.getReservation(any()))
            .thenThrow(new IllegalArgumentException("Reservation not found"));

        mockMvc.perform(get("/api/admin/inventory/reservations/{id}", NONEXISTENT_ID))
            .andExpect(status().isBadRequest());
    }

    // --- GET /api/admin/inventory/reservations ---

    @Test
    void listWithoutParamsShouldReturn200() throws Exception {
        Reservation r1 = createActiveReservation();
        Reservation r2 = new Reservation(
            ReservationId.generate(), "prod-2", "kg", "WH-01",
            5.0, null, "SYSTEM", null);

        Page<Reservation> page = new PageImpl<>(List.of(r1, r2), PageRequest.of(0, 20), 2);
        when(reservationService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(2))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listByProduct_shouldReturn200() throws Exception {
        Reservation r = createActiveReservation();
        ReservationFilter filter = new ReservationFilter(null, null, "prod-1", null, null, null);
        Page<Reservation> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);
        when(reservationService.listAll(any(), eq(filter))).thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations")
                .param("productId", "prod-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].productId").value("prod-1"))
            .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithPageAndPageSizeShouldReturnPagedResponse() throws Exception {
        Reservation r = createReservation("prod-1", "piece", "WH-01", 10.0, ReservationStatus.ACTIVE);
        Page<Reservation> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(reservationService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations?page=0&pageSize=20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].productId").value("prod-1"))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.totalPages").value(1))
            .andExpect(jsonPath("$.hasNext").value(false))
            .andExpect(jsonPath("$.hasPrevious").value(false));
    }

    @Test
    void listWithSecondPageShouldReturnRemainingItems() throws Exception {
        Reservation r1 = createReservation("prod-1", "piece", "WH-01", 10.0, ReservationStatus.ACTIVE);
        Reservation r2 = createReservation("prod-2", "kg", "WH-02", 5.0, ReservationStatus.CONSUMED);

        Page<Reservation> page = new PageImpl<>(List.of(r2), PageRequest.of(1, 1), 2);

        when(reservationService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations?page=1&pageSize=1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(1))
            .andExpect(jsonPath("$.page").value(1))
            .andExpect(jsonPath("$.pageSize").value(1))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithStatusFilterShouldReturnFilteredResults() throws Exception {
        Reservation r = createReservation("prod-1", "piece", "WH-01", 10.0, ReservationStatus.ACTIVE);
        Page<Reservation> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(reservationService.listAll(any(), eq(new ReservationFilter(null, "ACTIVE", null, null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations?status=ACTIVE&page=0&pageSize=20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].status").value("ACTIVE"))
            .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithProductIdFilterShouldReturnFilteredResults() throws Exception {
        Reservation r = createReservation("prod-1", "piece", "WH-01", 10.0, ReservationStatus.ACTIVE);
        Page<Reservation> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(reservationService.listAll(any(), eq(new ReservationFilter(null, null, "prod-1", null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/inventory/reservations?productId=prod-1&page=0&pageSize=20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].productId").value("prod-1"))
            .andExpect(jsonPath("$.page").value(0));
    }

    // --- GET /api/admin/inventory/reservations/availability/{productId} ---

    @Test
    void getAvailability_shouldReturn200() throws Exception {
        ch.sghaier.mystocky.inventory.internal.reservation.InventoryAvailability avail =
            new ch.sghaier.mystocky.inventory.internal.reservation.InventoryAvailability(
                "prod-1", "piece", 100.0, 20.0, 5);
        when(availabilityService.getAvailability("prod-1", "piece"))
            .thenReturn(avail);

        mockMvc.perform(get("/api/admin/inventory/reservations/availability/{productId}", "prod-1")
                .param("unit", "piece"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.physicalQuantity").value(100.0))
            .andExpect(jsonPath("$.reservedQuantity").value(20.0))
            .andExpect(jsonPath("$.availableQuantity").value(80.0));
    }
}
