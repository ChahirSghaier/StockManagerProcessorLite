package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.domain.entity.NotificationJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaNotificationRepository;
import ch.sghaier.mystocky.dto.NotificationResponse;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.entities.NotificationType;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.utilities.LocationDisplayHelper;
import lombok.RequiredArgsConstructor;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageRequest;
import org.springframework.data.domain.Pageable;
import org.springframework.stereotype.Service;

import java.time.LocalDateTime;
import java.util.List;
import java.util.UUID;

@Service
@RequiredArgsConstructor
public class NotificationService {
    private final JpaNotificationRepository notificationRepository;

    public void createStockMinReachedAlert(
            String userId,
            String produitId,
            String sku,
            String unite,
            String locationCode,
            String message
    ) {
        createStockNotification(
                NotificationType.STOCK_MIN_REACHED,
                "Alerte stock minimum",
                userId,
                produitId,
                sku,
                unite,
                locationCode,
                message
        );
    }

    public void createStockMinRecoveredAlert(
            String userId,
            String produitId,
            String sku,
            String unite,
            String locationCode,
            String message
    ) {
        createStockNotification(
                NotificationType.STOCK_MIN_RECOVERED,
                "Stock minimum retabli",
                userId,
                produitId,
                sku,
                unite,
                locationCode,
                message
        );
    }

    public void createFactureCreatedAlert(String userId, String numeroFacture, String message) {
        createSimpleNotification(
                NotificationType.FACTURE_CREATED,
                "Facture creee",
                userId,
                appendNumeroFacture(message, numeroFacture)
        );
    }

    public void createFacturePaidAlert(String userId, String numeroFacture, String message) {
        createSimpleNotification(
                NotificationType.FACTURE_PAID,
                "Paiement facture enregistre",
                userId,
                appendNumeroFacture(message, numeroFacture)
        );
    }

    public void createFactureCancelledAlert(String userId, String numeroFacture, String message) {
        createSimpleNotification(
                NotificationType.FACTURE_CANCELLED,
                "Facture annulee",
                userId,
                appendNumeroFacture(message, numeroFacture)
        );
    }

    public void createFactureReturnedAlert(String userId, String numeroFacture, String message) {
        createSimpleNotification(
                NotificationType.FACTURE_RETURNED,
                "Retour facture enregistre",
                userId,
                appendNumeroFacture(message, numeroFacture)
        );
    }

    public PagedResponse<NotificationResponse> listByUser(String userId, int page, int pageSize, boolean unreadOnly) {
        int safePageSize = Math.max(1, Math.min(pageSize, 100));
        Pageable pageable = PageRequest.of(page, safePageSize);
        Page<NotificationJpa> result;
        if (unreadOnly) {
            result = notificationRepository.findByUserIdAndLuFalseOrderByCreatedAtDesc(userId, pageable);
        } else {
            result = notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable);
        }
        return PagedResponse.<NotificationResponse>builder()
                .content(result.getContent().stream().map(this::toResponse).toList())
                .page(result.getNumber())
                .pageSize(result.getSize())
                .totalElements(result.getTotalElements())
                .totalPages(result.getTotalPages())
                .hasNext(result.hasNext())
                .hasPrevious(result.hasPrevious())
                .build();
    }

    public List<NotificationResponse> listByUser(String userId, int limit, boolean unreadOnly) {
        int safeLimit = Math.max(1, Math.min(limit, 100));
        Pageable pageable = PageRequest.of(0, safeLimit);
        if (unreadOnly) {
            return notificationRepository.findByUserIdAndLuFalseOrderByCreatedAtDesc(userId, pageable)
                    .stream()
                    .map(this::toResponse)
                    .toList();
        }
        return notificationRepository.findByUserIdOrderByCreatedAtDesc(userId, pageable)
                .stream()
                .map(this::toResponse)
                .toList();
    }

    public NotificationResponse markAsRead(String notificationId, String userId) {
        NotificationJpa notification = notificationRepository.findById(notificationId)
                .orElseThrow(() -> new NotFoundException("Notification introuvable : " + notificationId));
        if (!notification.getUserId().equals(userId)) {
            throw new NotFoundException("Notification introuvable : " + notificationId);
        }
        notification.setLu(true);
        notification.setReadAt(LocalDateTime.now());
        notificationRepository.save(notification);
        return toResponse(notification);
    }

    public int markAllAsRead(String userId) {
        int page = 0;
        int total = 0;
        while (true) {
            List<NotificationJpa> notifications = notificationRepository
                    .findByUserIdAndLuFalseOrderByCreatedAtDesc(userId, PageRequest.of(page, 200))
                    .getContent();
            if (notifications.isEmpty()) {
                break;
            }
            notifications.forEach(notification -> {
                notification.setLu(true);
                notification.setReadAt(LocalDateTime.now());
            });
            notificationRepository.saveAll(notifications);
            total += notifications.size();
            page++;
        }
        return total;
    }

    public long unreadCount(String userId) {
        return notificationRepository.countByUserIdAndLuFalse(userId);
    }

    private void createStockNotification(
            NotificationType type,
            String title,
            String userId,
            String produitId,
            String sku,
            String unite,
            String locationCode,
            String message
    ) {
        if (isBlank(userId)) {
            return;
        }

        String formattedMessage = LocationDisplayHelper.replaceCodesByLabels(message);
        if (!isBlank(locationCode)) {
            formattedMessage = formattedMessage + " | Localisation: " + LocationDisplayHelper.toDisplayLabel(locationCode);
        }

        NotificationJpa entity = new NotificationJpa();
        entity.setId(UUID.randomUUID().toString());
        entity.setType(type.name());
        entity.setTitle(title);
        entity.setMessage(formattedMessage + " (SKU: " + sku + ")");
        entity.setProduitId(produitId);
        entity.setUnite(unite);
        entity.setUserId(userId);
        entity.setLu(false);
        entity.setCreatedAt(LocalDateTime.now());
        notificationRepository.save(entity);
    }

    private void createSimpleNotification(
            NotificationType type,
            String title,
            String userId,
            String message
    ) {
        if (isBlank(userId)) {
            return;
        }

        String formattedMessage = LocationDisplayHelper.replaceCodesByLabels(message);

        NotificationJpa entity = new NotificationJpa();
        entity.setId(UUID.randomUUID().toString());
        entity.setType(type.name());
        entity.setTitle(title);
        entity.setMessage(formattedMessage);
        entity.setUserId(userId);
        entity.setLu(false);
        entity.setCreatedAt(LocalDateTime.now());
        notificationRepository.save(entity);
    }

    private NotificationResponse toResponse(NotificationJpa notification) {
        NotificationResponse response = NotificationResponse.from(notification);
        response.setMessage(LocationDisplayHelper.replaceCodesByLabels(response.getMessage()));
        return response;
    }

    private String appendNumeroFacture(String baseMessage, String numeroFacture) {
        if (isBlank(numeroFacture)) {
            return baseMessage;
        }
        return baseMessage + " [" + numeroFacture + "]";
    }

    private boolean isBlank(String value) {
        return value == null || value.isBlank();
    }
}
