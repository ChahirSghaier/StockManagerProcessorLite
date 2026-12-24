package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.config.SecurityConfig;
import ch.sghaier.mystocky.inventory.application.reservation.InventoryReservationUseCase;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationAvailabilityService;
import ch.sghaier.mystocky.inventory.internal.reservation.ReservationService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.SetupStateService;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.BeforeEach;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;
import org.springframework.test.context.TestPropertySource;
import org.springframework.security.test.context.support.WithMockUser;

import static org.mockito.Mockito.never;
import static org.mockito.Mockito.when;
import static org.mockito.Mockito.verify;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = InventoryReservationController.class)
@Import(SecurityConfig.class)
@AutoConfigureMockMvc
class InventoryMutationAuthorizationTest {
    @Autowired private MockMvc mockMvc;

    @MockBean private ReservationService reservationService;
    @MockBean private ReservationAvailabilityService availabilityService;
    @MockBean private InventoryReservationUseCase reservationUseCase;
    @MockBean private IntentLogService intentLogService;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private JwtTokenProvider jwtTokenProvider;
    @MockBean private SetupStateService setupStateService;

    @BeforeEach
    void setupIsMarkedComplete() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
    }

    @Test
    @WithMockUser(roles = "USER")
    void nonAdminCannotInvokeInventoryMutationRoute() throws Exception {
        mockMvc.perform(post("/api/admin/inventory/reservations")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isForbidden());

        verify(reservationUseCase, never()).create(org.mockito.ArgumentMatchers.any());
    }
}
