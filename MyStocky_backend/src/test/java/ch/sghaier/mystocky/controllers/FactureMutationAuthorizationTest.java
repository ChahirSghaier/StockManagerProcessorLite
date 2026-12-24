package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.config.SecurityConfig;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.ApplyGlobalDiscountUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CorrectInvoiceFinancialsUseCase;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentCommand;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceUseCase;
import ch.sghaier.mystocky.sales.api.rest.InvoiceRequestCommandMapper;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.SetupStateService;
import ch.sghaier.mystocky.services.facture.FactureService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import com.fasterxml.jackson.databind.ObjectMapper;
import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import org.junit.jupiter.api.BeforeEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.context.annotation.Import;
import org.springframework.http.MediaType;
import org.springframework.security.test.context.support.WithMockUser;
import org.springframework.test.context.TestPropertySource;
import org.springframework.test.web.servlet.MockMvc;

import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.anyInt;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(FactureController.class)
@Import(SecurityConfig.class)
@AutoConfigureMockMvc
class FactureMutationAuthorizationTest {
    @Autowired private MockMvc mockMvc;
    @Autowired private ObjectMapper objectMapper;

    @MockBean private FactureService factureService;
    @MockBean private CreateInvoiceUseCase createInvoiceUseCase;
    @MockBean private UpdateInvoiceUseCase updateInvoiceUseCase;
    @MockBean private AddInvoiceLineUseCase addInvoiceLineUseCase;
    @MockBean private RemoveInvoiceLineUseCase removeInvoiceLineUseCase;
    @MockBean private ValidateInvoiceUseCase validateInvoiceUseCase;
    @MockBean private CancelInvoiceUseCase cancelInvoiceUseCase;
    @MockBean private PayInvoiceUseCase payInvoiceUseCase;
    @MockBean private PayInvoiceBatchUseCase payInvoiceBatchUseCase;
    @MockBean private RefundPaymentUseCase refundPaymentUseCase;
    @MockBean private CreateInvoiceReturnUseCase createInvoiceReturnUseCase;
    @MockBean private CancelInvoiceReturnUseCase cancelInvoiceReturnUseCase;
    @MockBean private InvoiceRequestCommandMapper invoiceRequestCommandMapper;
    @MockBean private ApplyGlobalDiscountUseCase applyGlobalDiscountUseCase;
    @MockBean private CorrectInvoiceFinancialsUseCase correctInvoiceFinancialsUseCase;
    @MockBean private InvoiceFinancialCorrectionPort invoiceFinancialCorrectionPort;
    @MockBean private CurrentUserProvider currentUserProvider;
    @MockBean private IntentLogService intentLogService;
    @MockBean private JwtTokenProvider jwtTokenProvider;
    @MockBean private SetupStateService setupStateService;

    @BeforeEach
    void markSetupComplete() {
        when(setupStateService.isSetupCompleted()).thenReturn(true);
    }

    @Test
    void anonymousCannotListInvoices() throws Exception {
        mockMvc.perform(get("/api/factures"))
                .andExpect(status().isUnauthorized());

        verify(factureService, never()).listerFactures(anyInt(), anyInt(), any(), any(), any(), any(), any(), any(), any());
        verify(factureService, never()).listerFacturesPourAgent(any(), anyInt(), anyInt(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanListAllInvoices() throws Exception {
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);

        mockMvc.perform(get("/api/factures"))
                .andExpect(status().isOk());

        verify(factureService).listerFactures(0, 10, null, null, null, null, null, null, null);
        verify(factureService, never()).listerFacturesPourAgent(any(), anyInt(), anyInt(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCanOnlyUseScopedInvoiceList() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);

        mockMvc.perform(get("/api/factures"))
                .andExpect(status().isOk());

        verify(factureService).listerFacturesPourAgent("agent-a", 0, 10, null, null, null, null, null, null, null);
        verify(factureService, never()).listerFactures(anyInt(), anyInt(), any(), any(), any(), any(), any(), any(), any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void ownerAgentCanCorrectAndReadFinancialCorrectionHistory() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(correctInvoiceFinancialsUseCase.execute(any())).thenReturn(
                new ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection(
                        "correction-1", "invoice-agent-a",
                        new java.math.BigDecimal("100.000"),
                        new java.math.BigDecimal("90.000"),
                        java.math.BigDecimal.ZERO,
                        new java.math.BigDecimal("100.000"),
                        new java.math.BigDecimal("90.000"),
                        "agent-a", "Correction", java.time.LocalDateTime.now()));

        mockMvc.perform(post("/api/factures/invoice-agent-a/corrections-financieres")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montantNetCorrige\":90,\"motif\":\"Correction\"}"))
                .andExpect(status().isCreated());
        mockMvc.perform(get("/api/factures/invoice-agent-a/corrections-financieres"))
                .andExpect(status().isOk());

        verify(factureService, org.mockito.Mockito.times(2))
                .getFactureByIdForAgent("invoice-agent-a", "agent-a");
        verify(correctInvoiceFinancialsUseCase).execute(any());
        verify(invoiceFinancialCorrectionPort).findByInvoiceId("invoice-agent-a");
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCanCreateSaleAndStockLinkedPurchase() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(invoiceRequestCommandMapper.toCreateCommand(any(CreateFactureRequest.class), eq("agent-a"), eq(false)))
                .thenReturn(new CreateInvoiceCommand(new Facture(), null, null, null, false, "agent-a", false));
        when(createInvoiceUseCase.execute(any(CreateInvoiceCommand.class)))
                .thenReturn(Facture.builder().id("invoice-created").build());

        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createRequest(TypeFacture.VENTE, null))))
                .andExpect(status().isCreated());
        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createRequest(
                                TypeFacture.ACHAT, "supplier-1"))))
                .andExpect(status().isCreated());

        verify(createInvoiceUseCase, org.mockito.Mockito.times(2)).execute(any(CreateInvoiceCommand.class));
    }

    @Test
    @WithMockUser(roles = "USER")
    void unsupportedRoleCannotInvokeInvoiceMutations() throws Exception {
        String body = objectMapper.writeValueAsString(createRequest(TypeFacture.VENTE, null));

        mockMvc.perform(post("/api/factures").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(put("/api/factures/invoice-1").contentType(MediaType.APPLICATION_JSON).content(body))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/factures/invoice-1/lignes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(lineRequest())))
                .andExpect(status().isForbidden());
        mockMvc.perform(delete("/api/factures/invoice-1/lignes/0"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/factures/invoice-1/validation"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/factures/invoice-1/annulation"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/factures/invoice-1/paiement")
                        .contentType(MediaType.APPLICATION_JSON).content(paymentBody()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/factures/invoice-1/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON).content(batchPaymentBody()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/factures/invoice-1/retours")
                        .contentType(MediaType.APPLICATION_JSON).content(returnBody()))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/factures/invoice-1/retours/return-1/annulation"))
                .andExpect(status().isForbidden());

        verify(createInvoiceUseCase, never()).execute(any());
        verify(updateInvoiceUseCase, never()).execute(any());
        verify(addInvoiceLineUseCase, never()).execute(any());
        verify(removeInvoiceLineUseCase, never()).execute(any());
        verify(validateInvoiceUseCase, never()).execute(any());
        verify(cancelInvoiceUseCase, never()).execute(any());
        verify(payInvoiceUseCase, never()).execute(any());
        verify(payInvoiceBatchUseCase, never()).execute(any());
        verify(createInvoiceReturnUseCase, never()).execute(any());
        verify(cancelInvoiceReturnUseCase, never()).execute(any());
        verify(correctInvoiceFinancialsUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(roles = "USER")
    void unsupportedRoleCannotCreateOrCancelInvoiceReturn() throws Exception {
        mockMvc.perform(post("/api/factures/invoice-1/retours")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(returnBody()))
                .andExpect(status().isForbidden());
        mockMvc.perform(post("/api/factures/invoice-1/corrections-financieres")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montantNetCorrige\":90,\"motif\":\"Correction\"}"))
                .andExpect(status().isForbidden());
        mockMvc.perform(get("/api/factures/invoice-1/corrections-financieres"))
                .andExpect(status().isForbidden());
        mockMvc.perform(patch("/api/factures/invoice-1/retours/return-1/annulation"))
                .andExpect(status().isForbidden());
    }

    @Test
    void anonymousCannotCreateOrCancelInvoiceReturn() throws Exception {
        mockMvc.perform(post("/api/factures/invoice-1/retours")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(returnBody()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/factures/invoice-1/retours/return-1/annulation"))
                .andExpect(status().isUnauthorized());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void ownerAgentCanCreateAndCancelInvoiceReturn() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        Facture invoice = Facture.builder().id("invoice-agent-a").type(TypeFacture.VENTE).build();
        when(createInvoiceReturnUseCase.execute(any())).thenReturn(invoice);
        when(cancelInvoiceReturnUseCase.execute(any())).thenReturn(invoice);

        mockMvc.perform(post("/api/factures/invoice-agent-a/retours")
                        .contentType(MediaType.APPLICATION_JSON).content(returnBody()))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-a/retours/return-1/annulation"))
                .andExpect(status().isOk());

        verify(factureService, org.mockito.Mockito.times(2))
                .getFactureByIdForAgent("invoice-agent-a", "agent-a");
        verify(createInvoiceReturnUseCase).execute(any());
        verify(cancelInvoiceReturnUseCase).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCannotCreateOrCancelReturnForAnotherAgentsInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        doThrow(new NotFoundException("Facture introuvable"))
                .when(factureService).getFactureByIdForAgent("invoice-agent-b", "agent-a");

        mockMvc.perform(post("/api/factures/invoice-agent-b/retours")
                        .contentType(MediaType.APPLICATION_JSON).content(returnBody()))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/retours/return-1/annulation"))
                .andExpect(status().isNotFound());

        verify(createInvoiceReturnUseCase, never()).execute(any());
        verify(cancelInvoiceReturnUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCannotCorrectOrReadCorrectionsForAnotherAgentsInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        doThrow(new NotFoundException("Facture introuvable"))
                .when(factureService).getFactureByIdForAgent("invoice-agent-b", "agent-a");

        mockMvc.perform(post("/api/factures/invoice-agent-b/corrections-financieres")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"montantNetCorrige\":90,\"motif\":\"Correction\"}"))
                .andExpect(status().isNotFound());
        mockMvc.perform(get("/api/factures/invoice-agent-b/corrections-financieres"))
                .andExpect(status().isNotFound());

        verify(correctInvoiceFinancialsUseCase, never()).execute(any());
        verify(invoiceFinancialCorrectionPort, never()).findByInvoiceId(any());
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanCreateAndCancelInvoiceReturn() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-a");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        Facture invoice = Facture.builder().id("invoice-admin").type(TypeFacture.VENTE).build();
        when(createInvoiceReturnUseCase.execute(any())).thenReturn(invoice);
        when(cancelInvoiceReturnUseCase.execute(any())).thenReturn(invoice);

        mockMvc.perform(post("/api/factures/invoice-admin/retours")
                        .contentType(MediaType.APPLICATION_JSON).content(returnBody()))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-admin/retours/return-1/annulation"))
                .andExpect(status().isOk());

        verify(createInvoiceReturnUseCase).execute(any());
        verify(cancelInvoiceReturnUseCase).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCannotEditOrChangeLinesOfAnotherAgentsInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        doThrow(new NotFoundException("Facture introuvable"))
                .when(factureService).getFactureByIdForAgent("invoice-agent-b", "agent-a");
        String updateBody = objectMapper.writeValueAsString(createRequest(TypeFacture.VENTE, null));
        String lineBody = objectMapper.writeValueAsString(lineRequest());

        mockMvc.perform(put("/api/factures/invoice-agent-b")
                        .contentType(MediaType.APPLICATION_JSON).content(updateBody))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/factures/invoice-agent-b/lignes")
                        .contentType(MediaType.APPLICATION_JSON).content(lineBody))
                .andExpect(status().isNotFound());
        mockMvc.perform(delete("/api/factures/invoice-agent-b/lignes/0"))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/validation"))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/annulation"))
                .andExpect(status().isNotFound());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/paiement")
                        .contentType(MediaType.APPLICATION_JSON).content(paymentBody()))
                .andExpect(status().isNotFound());
        mockMvc.perform(post("/api/factures/invoice-agent-b/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON).content(batchPaymentBody()))
                .andExpect(status().isNotFound());

        verify(factureService, org.mockito.Mockito.times(7))
                .getFactureByIdForAgent("invoice-agent-b", "agent-a");
        verify(updateInvoiceUseCase, never()).execute(any());
        verify(addInvoiceLineUseCase, never()).execute(any());
        verify(removeInvoiceLineUseCase, never()).execute(any());
        verify(validateInvoiceUseCase, never()).execute(any());
        verify(cancelInvoiceUseCase, never()).execute(any());
        verify(payInvoiceUseCase, never()).execute(any());
        verify(payInvoiceBatchUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCanMutateOwnInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(factureService.getFactureByIdForAgent("invoice-agent-a", "agent-a"))
                .thenReturn(FactureResponse.builder().id("invoice-agent-a").build());
        when(invoiceRequestCommandMapper.toUpdateCommand(eq("invoice-agent-a"), any(), eq("agent-a")))
                .thenReturn(new UpdateInvoiceCommand("invoice-agent-a", new Facture(), true, null, null, null, "agent-a"));
        when(invoiceRequestCommandMapper.toAddLineCommand(eq("invoice-agent-a"), any(), eq("agent-a")))
                .thenReturn(new AddInvoiceLineCommand("invoice-agent-a", new ch.sghaier.mystocky.entities.facture.LigneFacture(), "agent-a"));
        when(invoiceRequestCommandMapper.toRemoveLineCommand("invoice-agent-a", 0, "agent-a"))
                .thenReturn(new RemoveInvoiceLineCommand("invoice-agent-a", 0, "agent-a"));
        when(updateInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(addInvoiceLineUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(removeInvoiceLineUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(validateInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(cancelInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(invoiceRequestCommandMapper.toPayCommand(eq("invoice-agent-a"), any(), eq("agent-a")))
                .thenReturn(paymentCommand("invoice-agent-a", "agent-a"));
        when(payInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());
        when(invoiceRequestCommandMapper.toPayBatchCommand(eq("invoice-agent-a"), any(), eq("agent-a")))
                .thenReturn(batchPaymentCommand("invoice-agent-a", "agent-a"));
        when(payInvoiceBatchUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());

        mockMvc.perform(put("/api/factures/invoice-agent-a")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createRequest(TypeFacture.VENTE, null))))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/factures/invoice-agent-a/lignes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(lineRequest())))
                .andExpect(status().isOk());
        mockMvc.perform(delete("/api/factures/invoice-agent-a/lignes/0"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-a/validation"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-a/annulation"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-a/paiement")
                        .contentType(MediaType.APPLICATION_JSON).content(paymentBody()))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/factures/invoice-agent-a/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON).content(batchPaymentBody()))
                .andExpect(status().isOk());

        verify(factureService, org.mockito.Mockito.times(7))
                .getFactureByIdForAgent("invoice-agent-a", "agent-a");
        verify(validateInvoiceUseCase).execute(new ValidateInvoiceCommand("invoice-agent-a", "agent-a", false));
        verify(cancelInvoiceUseCase).execute(new CancelInvoiceCommand("invoice-agent-a", null, "agent-a"));
        verify(payInvoiceUseCase).execute(paymentCommand("invoice-agent-a", "agent-a"));
        verify(payInvoiceBatchUseCase).execute(batchPaymentCommand("invoice-agent-a", "agent-a"));
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanEditInvoiceWithoutAgentOwnershipLookup() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-a");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(invoiceRequestCommandMapper.toUpdateCommand(eq("invoice-agent-b"), any(), eq("admin-a")))
                .thenReturn(new UpdateInvoiceCommand("invoice-agent-b", new Facture(), true, null, null, null, "admin-a"));
        when(updateInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());

        mockMvc.perform(put("/api/factures/invoice-agent-b")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(createRequest(TypeFacture.VENTE, null))))
                .andExpect(status().isOk());

        verify(factureService, never()).getFactureByIdForAgent(any(), any());
        verify(updateInvoiceUseCase).execute(any(UpdateInvoiceCommand.class));
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanValidateInvoiceWithoutAgentOwnershipLookup() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-a");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(validateInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());
        when(cancelInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());
        when(invoiceRequestCommandMapper.toPayCommand(eq("invoice-agent-b"), any(), eq("admin-a")))
                .thenReturn(paymentCommand("invoice-agent-b", "admin-a"));
        when(payInvoiceUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());
        when(invoiceRequestCommandMapper.toPayBatchCommand(eq("invoice-agent-b"), any(), eq("admin-a")))
                .thenReturn(batchPaymentCommand("invoice-agent-b", "admin-a"));
        when(payInvoiceBatchUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());

        mockMvc.perform(patch("/api/factures/invoice-agent-b/validation"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/annulation"))
                .andExpect(status().isOk());
        mockMvc.perform(patch("/api/factures/invoice-agent-b/paiement")
                        .contentType(MediaType.APPLICATION_JSON).content(paymentBody()))
                .andExpect(status().isOk());
        mockMvc.perform(post("/api/factures/invoice-agent-b/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON).content(batchPaymentBody()))
                .andExpect(status().isOk());

        verify(factureService, never()).getFactureByIdForAgent(any(), any());
        verify(validateInvoiceUseCase).execute(new ValidateInvoiceCommand("invoice-agent-b", "admin-a", true));
        verify(cancelInvoiceUseCase).execute(new CancelInvoiceCommand("invoice-agent-b", null, "admin-a"));
        verify(payInvoiceUseCase).execute(paymentCommand("invoice-agent-b", "admin-a"));
        verify(payInvoiceBatchUseCase).execute(batchPaymentCommand("invoice-agent-b", "admin-a"));
    }

    @Test
    void anonymousCannotValidateOrPayInvoice() throws Exception {
        mockMvc.perform(patch("/api/factures/invoice-1/validation"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/factures/invoice-1/annulation"))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(patch("/api/factures/invoice-1/paiement")
                        .contentType(MediaType.APPLICATION_JSON).content(paymentBody()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/factures/invoice-1/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON).content(batchPaymentBody()))
                .andExpect(status().isUnauthorized());
        mockMvc.perform(post("/api/factures/invoice-1/remboursement")
                        .contentType(MediaType.APPLICATION_JSON).content(refundBody()))
                .andExpect(status().isUnauthorized());
        verify(validateInvoiceUseCase, never()).execute(any());
        verify(cancelInvoiceUseCase, never()).execute(any());
        verify(payInvoiceUseCase, never()).execute(any());
        verify(payInvoiceBatchUseCase, never()).execute(any());
        verify(refundPaymentUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(roles = "USER")
    void unsupportedRoleCannotRefundInvoice() throws Exception {
        mockMvc.perform(post("/api/factures/invoice-1/remboursement")
                        .contentType(MediaType.APPLICATION_JSON).content(refundBody()))
                .andExpect(status().isForbidden());
        verify(refundPaymentUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCannotRefundAnotherAgentsInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        doThrow(new NotFoundException("Facture introuvable"))
                .when(factureService).getFactureByIdForAgent("invoice-agent-b", "agent-a");

        mockMvc.perform(post("/api/factures/invoice-agent-b/remboursement")
                        .contentType(MediaType.APPLICATION_JSON).content(refundBody()))
                .andExpect(status().isNotFound());
        verify(factureService).getFactureByIdForAgent("invoice-agent-b", "agent-a");
        verify(refundPaymentUseCase, never()).execute(any());
    }

    @Test
    @WithMockUser(username = "agent-a", roles = "AGENT")
    void agentCanRefundOwnedInvoice() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-a");
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(factureService.getFactureByIdForAgent("invoice-agent-a", "agent-a"))
                .thenReturn(ch.sghaier.mystocky.dto.facture.FactureResponse.builder().id("invoice-agent-a").build());
        when(invoiceRequestCommandMapper.toRefundCommand(eq("invoice-agent-a"), any(), eq("agent-a")))
                .thenReturn(new RefundPaymentCommand("invoice-agent-a", "agent-a",
                        ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES,
                        new java.math.BigDecimal("1"), null, null));
        when(refundPaymentUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-a").build());

        mockMvc.perform(post("/api/factures/invoice-agent-a/remboursement")
                        .contentType(MediaType.APPLICATION_JSON).content(refundBody()))
                .andExpect(status().isOk());
        verify(refundPaymentUseCase).execute(new RefundPaymentCommand("invoice-agent-a", "agent-a",
                ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES,
                new java.math.BigDecimal("1"), null, null));
    }

    @Test
    @WithMockUser(username = "admin-a", roles = "ADMIN")
    void adminCanRefundWithoutAgentOwnershipLookup() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-a");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(invoiceRequestCommandMapper.toRefundCommand(eq("invoice-agent-b"), any(), eq("admin-a")))
                .thenReturn(new RefundPaymentCommand("invoice-agent-b", "admin-a",
                        ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES,
                        new java.math.BigDecimal("1"), null, null));
        when(refundPaymentUseCase.execute(any())).thenReturn(Facture.builder().id("invoice-agent-b").build());

        mockMvc.perform(post("/api/factures/invoice-agent-b/remboursement")
                        .contentType(MediaType.APPLICATION_JSON).content(refundBody()))
                .andExpect(status().isOk());
        verify(factureService, never()).getFactureByIdForAgent(any(), any());
        verify(refundPaymentUseCase).execute(any(RefundPaymentCommand.class));
    }

    private String batchPaymentBody() throws Exception {
        return "{\"paiements\":[{\"modePaiement\":\"ESPECES\",\"montant\":10}]}";
    }

    private PayInvoiceBatchCommand batchPaymentCommand(String invoiceId, String actorId) {
        return new PayInvoiceBatchCommand(invoiceId, actorId,
                java.util.List.of(paymentCommand(invoiceId, actorId)));
    }

    private String paymentBody() throws Exception {
        return objectMapper.writeValueAsString(new ch.sghaier.mystocky.dto.facture.PaiementFactureRequest(
                ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES, new BigDecimal("10.00")));
    }

    private String refundBody() {
        return "{\"modePaiement\":\"ESPECES\",\"montant\":1}";
    }

    private String returnBody() {
        return "{\"produitId\":\"product-1\",\"unite\":\"piece\",\"quantite\":1}";
    }

    private PayInvoiceCommand paymentCommand(String invoiceId, String actorId) {
        return new PayInvoiceCommand(invoiceId, actorId, ch.sghaier.mystocky.entities.facture.ModePaiement.ESPECES,
                new BigDecimal("10.00"), null, null, null);
    }

    private CreateFactureRequest createRequest(TypeFacture type, String supplierId) {
        return CreateFactureRequest.builder()
                .typeFacture(type)
                .numeroFacture("AUTH-" + type)
                .fournisseurId(supplierId)
                .dateEmission(LocalDate.now())
                .lignes(List.of(lineRequest()))
                .build();
    }

    private LigneFactureRequest lineRequest() {
        return LigneFactureRequest.builder()
                .produitId("product-1")
                .nomProduit("Test product")
                .quantite(1d)
                .unite("PIECE")
                .prixUnitaire(new BigDecimal("10.00"))
                .build();
    }
}
