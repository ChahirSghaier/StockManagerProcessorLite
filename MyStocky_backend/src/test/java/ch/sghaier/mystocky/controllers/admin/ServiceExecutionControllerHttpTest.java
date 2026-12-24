package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.controllers.ServiceExecutionController;
import ch.sghaier.mystocky.domain.spec.ServiceExecutionFilter;
import ch.sghaier.mystocky.dto.service.ServiceExecutionResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.domain.entity.ServiceExecutionJpa;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.ServiceExecutionService;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.data.domain.Page;
import org.springframework.data.domain.PageImpl;
import org.springframework.data.domain.PageRequest;
import org.springframework.test.web.servlet.MockMvc;

import java.time.LocalDate;
import java.time.LocalDateTime;
import java.time.LocalTime;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = ServiceExecutionController.class)
@AutoConfigureMockMvc(addFilters = false)
class ServiceExecutionControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ServiceExecutionService serviceExecutionService;

    @MockBean
    private IntentLogService intentLogService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private ServiceExecutionResponse createExecution(String id, String status) {
        return ServiceExecutionResponse.builder()
                .id(id)
                .serviceCode("SV-" + id)
                .serviceLabel("Service " + id)
                .invoiceId("INV-" + id)
                .status(status)
                .createdAt(LocalDateTime.now())
                .build();
    }

    @Test
    void listWithoutParamsShouldReturnFlatList() throws Exception {
        ServiceExecutionResponse r1 = createExecution("1", "PLANNED");
        ServiceExecutionResponse r2 = createExecution("2", "DONE");
        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r1, r2), PageRequest.of(0, 20), 2);

        when(serviceExecutionService.list(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(2))
                .andExpect(jsonPath("$.content[0].serviceCode").value("SV-1"))
                .andExpect(jsonPath("$.content[1].serviceCode").value("SV-2"))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithPageAndPageSizeShouldReturnPagedResponse() throws Exception {
        ServiceExecutionResponse r = createExecution("1", "PLANNED");
        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r), PageRequest.of(0, 20), 1);

        when(serviceExecutionService.list(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions?page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].serviceCode").value("SV-1"))
                .andExpect(jsonPath("$.page").value(0))
                .andExpect(jsonPath("$.pageSize").value(20))
                .andExpect(jsonPath("$.totalElements").value(1))
                .andExpect(jsonPath("$.totalPages").value(1))
                .andExpect(jsonPath("$.hasNext").value(false))
                .andExpect(jsonPath("$.hasPrevious").value(false));
    }

    @Test
    void listWithSecondPageShouldReturnRemainingItems() throws Exception {
        ServiceExecutionResponse r1 = createExecution("1", "PLANNED");
        ServiceExecutionResponse r2 = createExecution("2", "DONE");

        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r2), PageRequest.of(1, 1), 2);

        when(serviceExecutionService.list(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions?page=1&pageSize=1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content.length()").value(1))
                .andExpect(jsonPath("$.content[0].serviceCode").value("SV-2"))
                .andExpect(jsonPath("$.page").value(1))
                .andExpect(jsonPath("$.pageSize").value(1))
                .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithSearchShouldReturnFilteredResults() throws Exception {
        ServiceExecutionResponse r = createExecution("1", "PLANNED");
        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r), PageRequest.of(0, 20), 1);

        ServiceExecutionFilter expectedFilter = new ServiceExecutionFilter(
                "SV-1", null, null, null, null, null, null);

        when(serviceExecutionService.list(eq(expectedFilter), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions?search=SV-1&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].serviceCode").value("SV-1"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithStatusFilterShouldReturnFilteredResults() throws Exception {
        ServiceExecutionResponse r = createExecution("1", "PLANNED");
        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r), PageRequest.of(0, 20), 1);

        ServiceExecutionFilter expectedFilter = new ServiceExecutionFilter(
                null, "PLANNED", null, null, null, null, null);

        when(serviceExecutionService.list(eq(expectedFilter), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions?status=PLANNED&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].status").value("PLANNED"))
                .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithCombinedFiltersShouldReturnFilteredResults() throws Exception {
        ServiceExecutionResponse r = createExecution("1", "PLANNED");
        Page<ServiceExecutionResponse> page = new PageImpl<>(
                List.of(r), PageRequest.of(0, 20), 1);

        ServiceExecutionFilter expectedFilter = new ServiceExecutionFilter(
                "SV-1", "PLANNED", null, null, null,
                LocalDate.parse("2026-01-01").atStartOfDay(),
                LocalDate.parse("2026-12-31").atTime(LocalTime.MAX));

        when(serviceExecutionService.list(eq(expectedFilter), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/services/executions?search=SV-1&status=PLANNED&dateFrom=2026-01-01&dateTo=2026-12-31&page=0&pageSize=20"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].serviceCode").value("SV-1"))
                .andExpect(jsonPath("$.page").value(0));
    }

    private ServiceExecutionJpa createJpa(String id, String status) {
        ServiceExecutionJpa e = new ServiceExecutionJpa();
        e.setId(id);
        e.setServiceCode("SV-" + id);
        e.setServiceLabel("Service " + id);
        e.setInvoiceId("INV-" + id);
        e.setStatus(status);
        e.setCreatedAt(LocalDateTime.now());
        return e;
    }
}
