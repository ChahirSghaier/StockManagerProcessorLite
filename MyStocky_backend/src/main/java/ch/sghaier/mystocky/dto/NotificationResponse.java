package ch.sghaier.mystocky.dto;

import ch.sghaier.mystocky.domain.entity.NotificationJpa;
import lombok.Builder;
import lombok.Data;

import java.time.LocalDateTime;

@Data
@Builder
public class NotificationResponse {
    private String id;
    private String type;
    private String title;
    private String message;
    private String produitId;
    private String unite;
    private Boolean read;
    private LocalDateTime createdAt;
    private LocalDateTime readAt;

    public static NotificationResponse from(NotificationJpa notification) {
        return NotificationResponse.builder()
                .id(notification.getId())
                .type(notification.getType())
                .title(notification.getTitle())
                .message(notification.getMessage())
                .produitId(notification.getProduitId())
                .unite(notification.getUnite())
                .read(notification.getLu())
                .createdAt(notification.getCreatedAt())
                .readAt(notification.getReadAt())
                .build();
    }
}
