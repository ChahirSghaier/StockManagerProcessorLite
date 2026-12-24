package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.transfer.domain.TransferOrder;
import ch.sghaier.mystocky.transfer.domain.TransferOrderId;
import ch.sghaier.mystocky.transfer.domain.TransferOrderLine;
import ch.sghaier.mystocky.transfer.domain.TransferOrderStatus;
import ch.sghaier.mystocky.transfer.internal.TransferFilter;
import ch.sghaier.mystocky.transfer.internal.TransferService;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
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

import java.time.Instant;
import java.util.List;
import java.util.UUID;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = TransferController.class)
@AutoConfigureMockMvc(addFilters = false)
class TransferControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private TransferService transferService;

    @MockBean
    private IntentLogService intentLogService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private TransferOrder createTransfer(String idSuffix, String source, String dest, TransferOrderStatus status) {
        TransferOrderId tid = new TransferOrderId(UUID.fromString("00000000-0000-0000-0000-00000000000" + idSuffix));
        List<TransferOrderLine> lines = List.of(new TransferOrderLine("PROD-00" + idSuffix, "piece", 10.0));
        TransferOrder t = TransferOrder.reconstruct(tid, source, dest, status,
            Instant.parse("2026-07-01T10:00:00Z"),
            status == TransferOrderStatus.COMPLETED ? Instant.parse("2026-07-01T12:00:00Z") : null,
            "tester", lines);
        return t;
    }

    @Test
    void listWithoutParamsShouldReturn200() throws Exception {
        TransferOrder t1 = createTransfer("1", "LOC-A", "LOC-B", TransferOrderStatus.DRAFT);
        TransferOrder t2 = createTransfer("2", "LOC-B", "LOC-C", TransferOrderStatus.COMPLETED);
        Page<TransferOrder> page = new PageImpl<>(List.of(t1, t2), PageRequest.of(0, 20), 2);

        when(transferService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/transfers"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(2))
            .andExpect(jsonPath("$.content[0].transferId").value("00000000-0000-0000-0000-000000000001"))
            .andExpect(jsonPath("$.content[1].transferId").value("00000000-0000-0000-0000-000000000002"))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithPageAndPageSizeShouldReturnPagedResponse() throws Exception {
        TransferOrder t = createTransfer("1", "LOC-A", "LOC-B", TransferOrderStatus.DRAFT);
        Page<TransferOrder> page = new PageImpl<>(
            List.of(t), PageRequest.of(0, 20), 1);

        when(transferService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/transfers?page=0&pageSize=20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].transferId").value("00000000-0000-0000-0000-000000000001"))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.totalPages").value(1))
            .andExpect(jsonPath("$.hasNext").value(false))
            .andExpect(jsonPath("$.hasPrevious").value(false));
    }

    @Test
    void listWithSecondPageShouldReturnRemainingItems() throws Exception {
        TransferOrder t1 = createTransfer("1", "LOC-A", "LOC-B", TransferOrderStatus.DRAFT);
        TransferOrder t2 = createTransfer("2", "LOC-B", "LOC-C", TransferOrderStatus.COMPLETED);

        Page<TransferOrder> page = new PageImpl<>(
            List.of(t2), PageRequest.of(1, 1), 2);

        when(transferService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/transfers?page=1&pageSize=1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(1))
            .andExpect(jsonPath("$.page").value(1))
            .andExpect(jsonPath("$.pageSize").value(1))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithStatusFilterShouldReturnFilteredResults() throws Exception {
        TransferOrder t = createTransfer("1", "LOC-A", "LOC-B", TransferOrderStatus.DRAFT);
        Page<TransferOrder> page = new PageImpl<>(
            List.of(t), PageRequest.of(0, 20), 1);

        when(transferService.listAll(any(), eq(new TransferFilter(null, "DRAFT", null, null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/transfers?status=DRAFT"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].status").value("DRAFT"))
            .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithAllFiltersShouldReturnPagedResponse() throws Exception {
        TransferOrder t = createTransfer("1", "LOC-A", "LOC-B", TransferOrderStatus.DRAFT);
        Page<TransferOrder> page = new PageImpl<>(
            List.of(t), PageRequest.of(0, 10), 1);

        when(transferService.listAll(any(),
            eq(new TransferFilter("search-term", "DRAFT", "LOC-A", "LOC-B", "2026-01-01T00:00:00Z", "2026-12-31T23:59:59Z"))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/transfers?page=0&pageSize=10&search=search-term&status=DRAFT&sourceLocation=LOC-A&destinationLocation=LOC-B&dateFrom=2026-01-01T00:00:00Z&dateTo=2026-12-31T23:59:59Z"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(10))
            .andExpect(jsonPath("$.totalElements").value(1));
    }
}
