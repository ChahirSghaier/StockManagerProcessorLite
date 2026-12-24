package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.dto.NotificationResponse;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.NotificationService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = NotificationController.class)
@AutoConfigureMockMvc(addFilters = false)
class NotificationControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private NotificationService notificationService;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void listNotificationsShouldUseCurrentUser() throws Exception {
        NotificationResponse notification = NotificationResponse.builder()
                .id("n-1")
                .type("STOCK_MIN_REACHED")
                .title("Alerte")
                .message("Stock bas")
                .read(false)
                .createdAt(LocalDateTime.now())
                .build();

        PagedResponse<NotificationResponse> paged = PagedResponse.<NotificationResponse>builder()
                .content(List.of(notification))
                .page(0).pageSize(20).totalElements(1L).totalPages(1)
                .hasNext(false).hasPrevious(false)
                .build();
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.listByUser("user-n", 0, 20, false)).thenReturn(paged);

        mockMvc.perform(get("/api/notifications")
                        .accept(MediaType.APPLICATION_JSON))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("n-1"))
                .andExpect(jsonPath("$.content[0].type").value("STOCK_MIN_REACHED"));

        verify(notificationService).listByUser("user-n", 0, 20, false);
    }

    @Test
    void listNotificationsWithParamsShouldUseProvidedValues() throws Exception {
        PagedResponse<NotificationResponse> empty = PagedResponse.<NotificationResponse>builder()
                .content(List.of())
                .page(0).pageSize(5).totalElements(0L).totalPages(0)
                .hasNext(false).hasPrevious(false)
                .build();
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.listByUser("user-n", 0, 5, true)).thenReturn(empty);

        mockMvc.perform(get("/api/notifications?page=0&pageSize=5&unreadOnly=true"))
                .andExpect(status().isOk());

        verify(notificationService).listByUser("user-n", 0, 5, true);
    }

    @Test
    void markAsReadShouldUseCurrentUser() throws Exception {
        NotificationResponse notification = NotificationResponse.builder()
                .id("n-2")
                .read(true)
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.markAsRead(eq("n-2"), eq("user-n"))).thenReturn(notification);

        mockMvc.perform(patch("/api/notifications/n-2/read"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("n-2"))
                .andExpect(jsonPath("$.read").value(true));

        verify(notificationService).markAsRead("n-2", "user-n");
    }

    @Test
    void markAsReadShouldReturn404WhenMissing() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.markAsRead(eq("n-404"), eq("user-n")))
                .thenThrow(new NotFoundException("Notification introuvable"));

        mockMvc.perform(patch("/api/notifications/n-404/read"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.status").value(404))
                .andExpect(jsonPath("$.message").value("Notification introuvable"));
    }

    @Test
    void markAllAsReadShouldReturnMessage() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.markAllAsRead("user-n")).thenReturn(3);

        mockMvc.perform(patch("/api/notifications/read-all"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.message").value("3 notification(s) marquee(s) comme lue(s)."));

        verify(notificationService).markAllAsRead("user-n");
    }

    @Test
    void unreadCountShouldReturnValue() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-n");
        when(notificationService.unreadCount("user-n")).thenReturn(7L);

        mockMvc.perform(get("/api/notifications/unread-count"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$").value(7));

        verify(notificationService).unreadCount("user-n");
    }
}
