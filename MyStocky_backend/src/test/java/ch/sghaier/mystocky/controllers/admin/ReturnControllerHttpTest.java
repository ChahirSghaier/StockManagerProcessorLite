package ch.sghaier.mystocky.controllers.admin;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.returns.domain.ReturnDirection;
import ch.sghaier.mystocky.returns.domain.ReturnOrder;
import ch.sghaier.mystocky.returns.domain.ReturnOrderId;
import ch.sghaier.mystocky.returns.domain.ReturnOrderLine;
import ch.sghaier.mystocky.returns.domain.ReturnOrderStatus;
import ch.sghaier.mystocky.returns.internal.ReturnFilter;
import ch.sghaier.mystocky.returns.internal.ReturnService;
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

@WebMvcTest(controllers = ReturnController.class)
@AutoConfigureMockMvc(addFilters = false)
class ReturnControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ReturnService returnService;

    @MockBean
    private IntentLogService intentLogService;

    @MockBean
    private CurrentUserProvider currentUserProvider;

    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    private ReturnOrder createReturn(String idSuffix, ReturnDirection direction, ReturnOrderStatus status) {
        ReturnOrderId rid = new ReturnOrderId(UUID.fromString("00000000-0000-0000-0000-00000000000" + idSuffix));
        List<ReturnOrderLine> lines = List.of(
            new ReturnOrderLine("PROD-00" + idSuffix, "piece", 5.0, "mov-001", "defective"));
        return ReturnOrder.reconstruct(rid, status, direction, "LOC-" + idSuffix,
            Instant.parse("2026-07-01T10:00:00Z"),
            status == ReturnOrderStatus.COMPLETED ? Instant.parse("2026-07-01T12:00:00Z") : null,
            "tester", lines);
    }

    @Test
    void listWithoutParamsShouldReturn200() throws Exception {
        ReturnOrder r1 = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        ReturnOrder r2 = createReturn("2", ReturnDirection.VENDOR_RETURN, ReturnOrderStatus.COMPLETED);
        Page<ReturnOrder> page = new PageImpl<>(List.of(r1, r2), PageRequest.of(0, 20), 2);

        when(returnService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/returns"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(2))
            .andExpect(jsonPath("$.content[0].returnOrderId").value("00000000-0000-0000-0000-000000000001"))
            .andExpect(jsonPath("$.content[1].returnOrderId").value("00000000-0000-0000-0000-000000000002"))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithPageAndPageSizeShouldReturnPagedResponse() throws Exception {
        ReturnOrder r = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        Page<ReturnOrder> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(returnService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/returns?page=0&pageSize=20"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].returnOrderId").value("00000000-0000-0000-0000-000000000001"))
            .andExpect(jsonPath("$.page").value(0))
            .andExpect(jsonPath("$.pageSize").value(20))
            .andExpect(jsonPath("$.totalElements").value(1))
            .andExpect(jsonPath("$.totalPages").value(1))
            .andExpect(jsonPath("$.hasNext").value(false))
            .andExpect(jsonPath("$.hasPrevious").value(false));
    }

    @Test
    void listWithSecondPageShouldReturnRemainingItems() throws Exception {
        ReturnOrder r1 = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        ReturnOrder r2 = createReturn("2", ReturnDirection.VENDOR_RETURN, ReturnOrderStatus.COMPLETED);

        Page<ReturnOrder> page = new PageImpl<>(List.of(r2), PageRequest.of(1, 1), 2);

        when(returnService.listAll(any(), any())).thenReturn(page);

        mockMvc.perform(get("/api/admin/returns?page=1&pageSize=1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content.length()").value(1))
            .andExpect(jsonPath("$.page").value(1))
            .andExpect(jsonPath("$.pageSize").value(1))
            .andExpect(jsonPath("$.totalElements").value(2));
    }

    @Test
    void listWithStatusFilterShouldReturnFilteredResults() throws Exception {
        ReturnOrder r = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        Page<ReturnOrder> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(returnService.listAll(any(), eq(new ReturnFilter(null, "DRAFT", null, null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/returns?status=DRAFT"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].status").value("DRAFT"))
            .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithDirectionFilterShouldReturnFilteredResults() throws Exception {
        ReturnOrder r = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        Page<ReturnOrder> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(returnService.listAll(any(), eq(new ReturnFilter(null, null, "CUSTOMER_RETURN", null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/returns?returnDirection=CUSTOMER_RETURN"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].direction").value("CUSTOMER_RETURN"))
            .andExpect(jsonPath("$.page").value(0));
    }

    @Test
    void listWithSearchShouldReturnFilteredResults() throws Exception {
        ReturnOrder r = createReturn("1", ReturnDirection.CUSTOMER_RETURN, ReturnOrderStatus.DRAFT);
        Page<ReturnOrder> page = new PageImpl<>(List.of(r), PageRequest.of(0, 20), 1);

        when(returnService.listAll(any(), eq(new ReturnFilter("LOC-1", null, null, null, null, null))))
            .thenReturn(page);

        mockMvc.perform(get("/api/admin/returns?search=LOC-1"))
            .andExpect(status().isOk())
            .andExpect(jsonPath("$.content[0].locationCode").value("LOC-1"))
            .andExpect(jsonPath("$.page").value(0));
    }
}
