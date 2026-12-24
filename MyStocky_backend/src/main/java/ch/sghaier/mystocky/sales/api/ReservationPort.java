package ch.sghaier.mystocky.sales.api;

public interface ReservationPort {
    boolean consume(String reservationId, String referenceType, String referenceId);
    String getLocationCode(String reservationId);
}
