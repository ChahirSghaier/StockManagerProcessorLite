package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.api.Intent;
import ch.sghaier.mystocky.api.IntentType;
import ch.sghaier.mystocky.dto.MessageResponse;
import ch.sghaier.mystocky.dto.NotificationResponse;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.NotificationService;
import lombok.RequiredArgsConstructor;
import org.springframework.web.bind.annotation.*;
import org.springframework.http.ResponseEntity;

@RestController
@RequestMapping("/api/notifications")
@RequiredArgsConstructor
public class NotificationController {

    private final NotificationService notificationService;
    private final CurrentUserProvider currentUserProvider;

    @GetMapping
    @Intent(IntentType.PROJECTION)
    public ResponseEntity<PagedResponse<NotificationResponse>> listNotifications(
            @RequestParam(defaultValue = "0") int page,
            @RequestParam(defaultValue = "20") int pageSize,
            @RequestParam(defaultValue = "false") boolean unreadOnly
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(notificationService.listByUser(userId, page, pageSize, unreadOnly));
    }

    @PatchMapping("/{id}/read")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<NotificationResponse> markAsRead(
            @PathVariable("id") String notificationId
    ) {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(notificationService.markAsRead(notificationId, userId));
    }

    @PatchMapping("/read-all")
    @Intent(IntentType.MUTATION)
    public ResponseEntity<MessageResponse> markAllAsRead() {
        String userId = currentUserProvider.getCurrentUserId();
        int count = notificationService.markAllAsRead(userId);
        return ResponseEntity.ok(new MessageResponse(count + " notification(s) marquee(s) comme lue(s)."));
    }

    @GetMapping("/unread-count")
    @Intent(IntentType.LOOKUP)
    public ResponseEntity<Long> unreadCount() {
        String userId = currentUserProvider.getCurrentUserId();
        return ResponseEntity.ok(notificationService.unreadCount(userId));
    }
}
