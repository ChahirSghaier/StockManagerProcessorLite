package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.dto.stock.TransferItemResponse;
import ch.sghaier.mystocky.dto.stock.TransferResponse;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferCommand;
import ch.sghaier.mystocky.transfer.application.immediate.ImmediateTransferUseCase;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferLine;
import ch.sghaier.mystocky.transfer.domain.immediate.ImmediateTransferResult;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.util.List;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = AdminTransferController.class)
@AutoConfigureMockMvc(addFilters = false)
class AdminTransferControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;

    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private ImmediateTransferUseCase transferUseCase;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void transferShouldReturn201() throws Exception {
        ImmediateTransferResult response = new ImmediateTransferResult(
                "t-1", "VALIDATED", "RESERVE", "RAYON-A",
                List.of(new ImmediateTransferLine("p-1", "SKU-001", "Product", new BigDecimal("5"), "piece")));

        when(transferUseCase.execute(any(ImmediateTransferCommand.class))).thenReturn(response);

        String body = """
                {
                    "fromLocationCode": "RESERVE",
                    "toLocationCode": "RAYON-A",
                    "items": [{"productId": "p-1", "quantity": 5}]
                }
                """;

        mockMvc.perform(post("/api/admin/stock/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.transferId").value("t-1"))
                .andExpect(jsonPath("$.status").value("VALIDATED"))
                .andExpect(jsonPath("$.items[0].productId").value("p-1"));
    }

    @Test
    void transferShouldReturn400WhenServiceThrows() throws Exception {
        when(transferUseCase.execute(any(ImmediateTransferCommand.class)))
                .thenThrow(new IllegalArgumentException("Source and destination must be different"));

        String body = """
                {
                    "fromLocationCode": "RESERVE",
                    "toLocationCode": "RESERVE",
                    "items": [{"productId": "p-1", "quantity": 5}]
                }
                """;

        mockMvc.perform(post("/api/admin/stock/transfers")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(body))
                .andExpect(status().isBadRequest());
    }
}
