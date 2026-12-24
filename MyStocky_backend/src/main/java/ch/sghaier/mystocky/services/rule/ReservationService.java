package ch.sghaier.mystocky.services.rule;

import java.util.Map;

public interface ReservationService {
    Map<String, Integer> getReservedByUnit(String productId);
}
