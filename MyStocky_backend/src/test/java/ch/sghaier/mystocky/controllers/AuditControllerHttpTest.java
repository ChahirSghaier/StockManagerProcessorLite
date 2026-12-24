package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.audit.AuditLogResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.AuditQueryService;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDateTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AuditController.class)
@AutoConfigureMockMvc(addFilters = false)
class AuditControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @MockBean
    private AuditQueryService auditQueryService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private AuditLogResponse createTestAuditLog() {
        return AuditLogResponse.builder()
                .id("a-1")
                .action("CREATE")
                .entityType("Facture")
                .userId("admin")
                .status("SUCCESS")
                .details("Facture creee")
                .timestamp(LocalDateTime.now())
                .build();
    }

    @Test
    void listAuditsShouldRejectNonAdminUser() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);

        mockMvc.perform(get("/api/audits"))
                .andExpect(status().isForbidden());

        verify(auditQueryService, never()).searchPage(any());
    }

    @Test
    void listAuditsShouldReturnLogsForAdmin() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        AuditLogResponse log = createTestAuditLog();
        PagedResponse<AuditLogResponse> paged = PagedResponse.<AuditLogResponse>builder()
                .content(List.of(log))
                .page(0)
                .pageSize(50)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();
        when(auditQueryService.searchPage(any())).thenReturn(paged);

        mockMvc.perform(get("/api/audits").param("limit", "10"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("a-1"))
                .andExpect(jsonPath("$.content[0].action").value("CREATE"));

        verify(auditQueryService).searchPage(any());
    }
}
