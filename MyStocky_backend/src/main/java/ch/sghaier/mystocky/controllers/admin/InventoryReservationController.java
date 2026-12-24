package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.inventory.api.dto.CreateReservationRequest;
import ch.sghaier.mystocky.inventory.api.dto.InventoryAvailabilityResponse;
import ch.sghaier.mystocky.inventory.api.dto.ReservationResponse;
import ch.sghaier.mystocky.inventory.application.reservation.CreateReservationCommand;
import ch.sghaier.mystocky.inventory.application.reservation.InventoryReservationUseCase;
import ch.sghaier.mystocky.inventory.domain.reservation.Reservation;
import ch.sghaier.mystocky.inventory.domain.reservation.ReservationId;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationAvailabilityService;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationFilter;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationService;
import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.data.domain.Sort;
import org.springframework.http.HttpStatus;
import org.springframework.http.ResponseEntity;
import org.springframework.security.access.prepost.PreAuthorize;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;
import java.time.Instant;

@RestController
@RequestMapping("/api/admin/inventory/reservations")
@RequiredArgsConstructor
@PreAuthorize("hasRole('ADMIN')")
public class InventoryReservationController {

    private final ReservationService reservationService;
    private final ReservationAvailabilityService availabilityService;
    private final InventoryReservationUseCase reservationUseCase;

    @PostMapping
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ReservationResponse> createReservation(
            @RequestBody CreateReservationRequest request) {
        ReservationResponse response = ReservationResponse.from(reservationUseCase.create(
                new CreateReservationCommand(request.productId(), request.unit(), request.locationCode(),
                        request.quantity(), request.expiresInSeconds(), request.contextType(), request.contextId())));
        return ResponseEntity.status(HttpStatus.CREATED).body(response);
    }

    @PostMapping("/{id}/cancel")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ReservationResponse> cancelReservation(@PathVariable String id) {
        return ResponseEntity.ok(ReservationResponse.from(reservationUseCase.cancel(id)));
    }

    @PostMapping("/{id}/consume")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<ReservationResponse> consumeReservation(@PathVariable String id) {
        return ResponseEntity.ok(ReservationResponse.from(reservationUseCase.consume(id)));
    }

    @GetMapping("/{id}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<ReservationResponse> getReservation(@PathVariable String id) {
        ReservationId reservationId = ReservationId.fromString(id);
        return ResponseEntity.ok(ReservationResponse.from(
            reservationService.getReservation(reservationId)));
    }

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<ReservationResponse>> listReservations(
            @RequestParam(required = false) Integer page,
            @RequestParam(required = false) Integer pageSize,
            @RequestParam(required = false) String search,
            @RequestParam(required = false) String status,
            @RequestParam(required = false) String productId,
            @RequestParam(required = false) String locationCode,
            @RequestParam(required = false) String dateFrom,
            @RequestParam(required = false) String dateTo) {

        int p = page != null ? page : 0;
        int ps = pageSize != null ? pageSize : 20;
        Pageable pageable = PageRequest.of(p, ps, Sort.by("createdAt").descending());
        ReservationFilter filter = new ReservationFilter(search, status, productId, locationCode, dateFrom, dateTo);
        Page<Reservation> resultPage = reservationService.listAll(pageable, filter);
        PagedResponse<ReservationResponse> paged = PagedResponse.<ReservationResponse>builder()
            .content(resultPage.getContent().stream().map(ReservationResponse::from).toList())
            .page(resultPage.getNumber())
            .pageSize(resultPage.getSize())
            .totalElements(resultPage.getTotalElements())
            .totalPages(resultPage.getTotalPages())
            .hasNext(resultPage.hasNext())
            .hasPrevious(resultPage.hasPrevious())
            .build();
        return ResponseEntity.ok(paged);
    }

    @GetMapping("/availability/{productId}")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<InventoryAvailabilityResponse> getAvailability(
            @PathVariable String productId,
            @RequestParam(required = false) String unit) {
        String u = unit != null ? unit : "DEFAULT";
        return ResponseEntity.ok(InventoryAvailabilityResponse.from(
            availabilityService.getAvailability(productId, u)));
    }
}
