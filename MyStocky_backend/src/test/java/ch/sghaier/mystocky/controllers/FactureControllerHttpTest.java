package ch.sghaier.mystocky.controllers;

import ch.sghaier.mystocky.config.JwtTokenProvider;
import ch.sghaier.mystocky.sales.application.invoice.ApplyGlobalDiscountCommand;
import ch.sghaier.mystocky.sales.application.invoice.ApplyGlobalDiscountUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CorrectInvoiceFinancialsUseCase;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrectionPort;
import ch.sghaier.mystocky.sales.api.InvoiceFinancialCorrection;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceBatchUseCase;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentCommand;
import ch.sghaier.mystocky.sales.application.invoice.RefundPaymentUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnCommand;
import ch.sghaier.mystocky.sales.application.invoice.CancelInvoiceReturnUseCase;
import ch.sghaier.mystocky.sales.application.invoice.ValidateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.AddInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.CreateInvoiceUseCase;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineCommand;
import ch.sghaier.mystocky.sales.application.invoice.RemoveInvoiceLineUseCase;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.UpdateInvoiceUseCase;
import ch.sghaier.mystocky.sales.api.rest.InvoiceRequestCommandMapper;
import ch.sghaier.mystocky.dto.PagedResponse;
import ch.sghaier.mystocky.dto.facture.AnnulationFactureRequest;
import ch.sghaier.mystocky.dto.facture.AnnulationRetourFactureRequest;
import ch.sghaier.mystocky.dto.facture.CreateFactureRequest;
import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.LigneFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureBatchRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.dto.facture.PaiementFactureResponse;
import ch.sghaier.mystocky.dto.facture.RefundRequest;
import ch.sghaier.mystocky.dto.facture.RetourFactureRequest;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.security.CurrentUserProvider;
import ch.sghaier.mystocky.services.IntentLogService;
import ch.sghaier.mystocky.services.facture.FactureService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import com.fasterxml.jackson.databind.ObjectMapper;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.autoconfigure.web.servlet.AutoConfigureMockMvc;
import org.springframework.boot.test.autoconfigure.web.servlet.WebMvcTest;
import org.springframework.boot.test.mock.mockito.MockBean;
import org.springframework.http.MediaType;
import org.springframework.mock.web.MockMultipartFile;
import org.springframework.test.web.servlet.MockMvc;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;

import static org.hamcrest.Matchers.containsString;
import static org.mockito.ArgumentMatchers.any;
import static org.mockito.ArgumentMatchers.eq;
import static org.mockito.ArgumentMatchers.isNull;
import static org.mockito.Mockito.doThrow;
import static org.mockito.Mockito.never;
import static org.mockito.Mockito.verify;
import static org.mockito.Mockito.when;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.delete;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.multipart;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.patch;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.post;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.put;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.content;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

@WebMvcTest(controllers = FactureController.class)
@AutoConfigureMockMvc(addFilters = false)
class FactureControllerHttpTest {

    @Autowired
    private MockMvc mockMvc;
    @Autowired
    private ObjectMapper objectMapper;

    @MockBean
    private FactureService factureService;
    @MockBean
    private CreateInvoiceUseCase createInvoiceUseCase;
    @MockBean
    private UpdateInvoiceUseCase updateInvoiceUseCase;
    @MockBean
    private AddInvoiceLineUseCase addInvoiceLineUseCase;
    @MockBean
    private RemoveInvoiceLineUseCase removeInvoiceLineUseCase;
    @MockBean
    private ValidateInvoiceUseCase validateInvoiceUseCase;
    @MockBean
    private CancelInvoiceUseCase cancelInvoiceUseCase;
    @MockBean
    private PayInvoiceUseCase payInvoiceUseCase;
    @MockBean
    private PayInvoiceBatchUseCase payInvoiceBatchUseCase;
    @MockBean
    private RefundPaymentUseCase refundPaymentUseCase;
    @MockBean
    private CreateInvoiceReturnUseCase createInvoiceReturnUseCase;
    @MockBean
    private CancelInvoiceReturnUseCase cancelInvoiceReturnUseCase;
    @MockBean
    private InvoiceRequestCommandMapper invoiceRequestCommandMapper;
    @MockBean
    private ApplyGlobalDiscountUseCase applyGlobalDiscountUseCase;
    @MockBean
    private CorrectInvoiceFinancialsUseCase correctInvoiceFinancialsUseCase;
    @MockBean
    private InvoiceFinancialCorrectionPort invoiceFinancialCorrectionPort;
    @MockBean
    private CurrentUserProvider currentUserProvider;
    @MockBean
    private IntentLogService intentLogService;
    @MockBean
    private JwtTokenProvider jwtTokenProvider;

    @Test
    void createFactureShouldReturn201AndUseCurrentUser() throws Exception {
        CreateFactureRequest request = buildCreateRequest("FAC-001");
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(invoiceRequestCommandMapper.toCreateCommand(any(CreateFactureRequest.class), eq("user-fac"), eq(true)))
                .thenReturn(new CreateInvoiceCommand(Facture.builder().id("fact-1").numeroFacture("FAC-001").build(),
                        null, null, null, false, "user-fac", true));
        when(createInvoiceUseCase.execute(any(CreateInvoiceCommand.class)))
                .thenReturn(Facture.builder().id("fact-1").numeroFacture("FAC-001").build());

        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("fact-1"));

        verify(createInvoiceUseCase).execute(any(CreateInvoiceCommand.class));
    }

    @Test
    void financialCorrectionRequiresReasonAndReturnsLinkedCorrection() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("admin-user");
        when(correctInvoiceFinancialsUseCase.execute(any())).thenReturn(new InvoiceFinancialCorrection(
                "correction-1",
                "invoice-1",
                new BigDecimal("100.000"),
                new BigDecimal("90.000"),
                new BigDecimal("20.000"),
                new BigDecimal("80.000"),
                new BigDecimal("70.000"),
                "admin-user",
                "Prix rectifie",
                LocalDateTime.parse("2026-10-20T10:00:00")
        ));

        mockMvc.perform(post("/api/factures/invoice-1/corrections-financieres")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("""
                                {"montantNetCorrige":90.000,"motif":"Prix rectifie"}
                                """))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.invoiceId").value("invoice-1"))
                .andExpect(jsonPath("$.amountAfter").value(90.000))
                .andExpect(jsonPath("$.actorId").value("admin-user"));
    }

    @Test
    void createFactureShouldReturn400WhenBodyInvalid() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        CreateFactureRequest invalid = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("FAC-INVALID")
                .fournisseur("")
                .dateEmission(LocalDate.now())
                .build();
        Facture draft = new Facture();
        draft.setType(TypeFacture.ACHAT);
        CreateInvoiceCommand command = new CreateInvoiceCommand(draft, null, null, null, false, "user-fac", true);
        when(invoiceRequestCommandMapper.toCreateCommand(any(CreateFactureRequest.class), eq("user-fac"), eq(true)))
                .thenReturn(command);
        when(createInvoiceUseCase.execute(command))
                .thenThrow(new IllegalArgumentException("Fournisseur obligatoire pour une facture achat"));

        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalid)))
                .andExpect(status().isBadRequest());

        verify(createInvoiceUseCase).execute(command);
    }

    @Test
    void updateFactureShouldUseCurrentUser() throws Exception {
        CreateFactureRequest request = buildCreateRequest("FAC-002");
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(true);
        when(invoiceRequestCommandMapper.toUpdateCommand(eq("fact-2"), any(CreateFactureRequest.class), eq("user-fac")))
                .thenReturn(new UpdateInvoiceCommand("fact-2", new Facture(), true, null, null, null, "user-fac"));
        when(updateInvoiceUseCase.execute(any(UpdateInvoiceCommand.class)))
                .thenReturn(Facture.builder().id("fact-2").numeroFacture("FAC-002").build());

        mockMvc.perform(put("/api/factures/fact-2")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-2"));

        verify(updateInvoiceUseCase).execute(any(UpdateInvoiceCommand.class));
    }

    @Test
    void ajouterLigneShouldUseCurrentUser() throws Exception {
        LigneFactureRequest request = LigneFactureRequest.builder()
                .produitId("prod-1")
                .nomProduit("Produit Test")
                .quantite(2d)
                .unite("l")
                .prixUnitaire(new BigDecimal("10"))
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(invoiceRequestCommandMapper.toAddLineCommand(eq("fact-3"), any(LigneFactureRequest.class), eq("user-fac")))
                .thenReturn(new AddInvoiceLineCommand("fact-3", new ch.sghaier.mystocky.entities.facture.LigneFacture(), "user-fac"));
        when(addInvoiceLineUseCase.execute(any(AddInvoiceLineCommand.class)))
                .thenReturn(Facture.builder().id("fact-3").numeroFacture("FAC-003").build());

        mockMvc.perform(post("/api/factures/fact-3/lignes")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-3"));

        verify(addInvoiceLineUseCase).execute(any(AddInvoiceLineCommand.class));
    }

    @Test
    void supprimerLigneShouldUseCurrentUser() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(invoiceRequestCommandMapper.toRemoveLineCommand("fact-4", 1, "user-fac"))
                .thenReturn(new RemoveInvoiceLineCommand("fact-4", 1, "user-fac"));
        when(removeInvoiceLineUseCase.execute(any(RemoveInvoiceLineCommand.class)))
                .thenReturn(Facture.builder().id("fact-4").numeroFacture("FAC-004").build());

        mockMvc.perform(delete("/api/factures/fact-4/lignes/1"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-4"));

        verify(removeInvoiceLineUseCase).execute(any(RemoveInvoiceLineCommand.class));
    }

    @Test
    void payerFactureShouldUseCurrentUser() throws Exception {
        PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.CHEQUE, new BigDecimal("42.50"));

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        PayInvoiceCommand command = new PayInvoiceCommand("fact-5", "user-fac", ModePaiement.CHEQUE,
                new BigDecimal("42.50"), null, null, null);
        when(invoiceRequestCommandMapper.toPayCommand("fact-5", request, "user-fac")).thenReturn(command);
        when(payInvoiceUseCase.execute(command))
                .thenReturn(Facture.builder().id("fact-5").numeroFacture("FAC-005").build());

        mockMvc.perform(patch("/api/factures/fact-5/paiement")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5"));

        verify(invoiceRequestCommandMapper).toPayCommand("fact-5", request, "user-fac");
        verify(payInvoiceUseCase).execute(command);
    }

    @Test
    void payerFactureBatchShouldUseCurrentUser() throws Exception {
        PaiementFactureBatchRequest request = new PaiementFactureBatchRequest(List.of(
                new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("20.00")),
                new PaiementFactureRequest(ModePaiement.CARTE_BANCAIRE, new BigDecimal("22.50"))
        ));

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        PayInvoiceBatchCommand command = new PayInvoiceBatchCommand("fact-5", "user-fac", List.of());
        when(invoiceRequestCommandMapper.toPayBatchCommand(eq("fact-5"), any(PaiementFactureBatchRequest.class), eq("user-fac")))
                .thenReturn(command);
        when(payInvoiceBatchUseCase.execute(command))
                .thenReturn(Facture.builder().id("fact-5").numeroFacture("FAC-005").build());

        mockMvc.perform(post("/api/factures/fact-5/paiements/batch")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5"));

        verify(invoiceRequestCommandMapper).toPayBatchCommand(eq("fact-5"), any(PaiementFactureBatchRequest.class), eq("user-fac"));
        verify(payInvoiceBatchUseCase).execute(command);
    }

    @Test
    void globalDiscountShouldUseApplicationCommandAndPreserveResponseContract() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(applyGlobalDiscountUseCase.execute(any(ApplyGlobalDiscountCommand.class)))
                .thenReturn(Facture.builder().id("fact-discount").numeroFacture("FAC-DISCOUNT").build());

        mockMvc.perform(patch("/api/factures/fact-discount/remise-globale")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{\"remiseGlobale\":\"5.000\"}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-discount"));

        org.mockito.ArgumentCaptor<ApplyGlobalDiscountCommand> command =
                org.mockito.ArgumentCaptor.forClass(ApplyGlobalDiscountCommand.class);
        verify(applyGlobalDiscountUseCase).execute(command.capture());
        org.junit.jupiter.api.Assertions.assertEquals("fact-discount", command.getValue().invoiceId());
        org.junit.jupiter.api.Assertions.assertEquals(new BigDecimal("5.000"), command.getValue().amount());
        org.junit.jupiter.api.Assertions.assertEquals("user-fac", command.getValue().actorId());
    }

    @Test
    void payerFactureShouldReturn409WhenServiceThrowsConflict() throws Exception {
        PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("10.00"));

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        PayInvoiceCommand command = new PayInvoiceCommand("fact-conflict", "user-fac", ModePaiement.ESPECES,
                new BigDecimal("10.00"), null, null, null);
        when(invoiceRequestCommandMapper.toPayCommand("fact-conflict", request, "user-fac")).thenReturn(command);
        when(payInvoiceUseCase.execute(command)).thenThrow(new ConflictException("Conflit paiement"));

        mockMvc.perform(patch("/api/factures/fact-conflict/paiement")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Conflit paiement"));
    }

    @Test
    void annulerFactureShouldUseCurrentUser() throws Exception {
        AnnulationFactureRequest request = AnnulationFactureRequest.builder()
                .motif("Erreur de saisie")
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(cancelInvoiceUseCase.execute(new CancelInvoiceCommand("fact-5a", "Erreur de saisie", "user-fac")))
                .thenReturn(Facture.builder().id("fact-5a").numeroFacture("FAC-005A").build());

        mockMvc.perform(patch("/api/factures/fact-5a/annulation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5a"));

        verify(cancelInvoiceUseCase).execute(new CancelInvoiceCommand("fact-5a", "Erreur de saisie", "user-fac"));
    }

    @Test
    void annulerFactureShouldAllowEmptyBody() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(cancelInvoiceUseCase.execute(new CancelInvoiceCommand("fact-5b", null, "user-fac")))
                .thenReturn(Facture.builder().id("fact-5b").numeroFacture("FAC-005B").build());

        mockMvc.perform(patch("/api/factures/fact-5b/annulation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5b"));

        verify(cancelInvoiceUseCase).execute(new CancelInvoiceCommand("fact-5b", null, "user-fac"));
    }

    @Test
    void enregistrerRetourShouldUseCurrentUser() throws Exception {
        RetourFactureRequest request = RetourFactureRequest.builder()
                .produitId("prod-1")
                .unite("piece")
                .quantite(2.0d)
                .motif("Retour client")
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(createInvoiceReturnUseCase.execute(any()))
                .thenReturn(Facture.builder().id("fact-5c").numeroFacture("FAC-005C").build());

        mockMvc.perform(post("/api/factures/fact-5c/retours")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5c"));

        verify(createInvoiceReturnUseCase).execute(new CreateInvoiceReturnCommand(
                "fact-5c", "prod-1", "piece", new BigDecimal("2.0"), null, null,
                "Retour client", "user-fac"));
    }

    @Test
    void enregistrerRetourShouldReturn400WhenBodyInvalid() throws Exception {
        RetourFactureRequest invalidRequest = RetourFactureRequest.builder()
                .produitId(" ")
                .unite(" ")
                .quantite(0d)
                .build();

        mockMvc.perform(post("/api/factures/fact-5d/retours")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalidRequest)))
                .andExpect(status().isBadRequest());

        verify(createInvoiceReturnUseCase, never()).execute(any());
    }

    @Test
    void annulerRetourShouldUseCurrentUser() throws Exception {
        AnnulationRetourFactureRequest request = AnnulationRetourFactureRequest.builder()
                .motif("Erreur de retour")
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(cancelInvoiceReturnUseCase.execute(any()))
                .thenReturn(Facture.builder().id("fact-5e").numeroFacture("FAC-005E").build());

        mockMvc.perform(patch("/api/factures/fact-5e/retours/ret-1/annulation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5e"));

        verify(cancelInvoiceReturnUseCase).execute(
                new CancelInvoiceReturnCommand("fact-5e", "ret-1", "Erreur de retour", "user-fac"));
    }

    @Test
    void annulerRetourShouldAllowEmptyBody() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(cancelInvoiceReturnUseCase.execute(any()))
                .thenReturn(Facture.builder().id("fact-5f").numeroFacture("FAC-005F").build());

        mockMvc.perform(patch("/api/factures/fact-5f/retours/ret-2/annulation")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content("{}"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-5f"));

        verify(cancelInvoiceReturnUseCase).execute(
                new CancelInvoiceReturnCommand("fact-5f", "ret-2", null, "user-fac"));
    }
    @Test
    void rembourserFactureShouldUseCurrentUser() throws Exception {
        RefundRequest request = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("50.00"))
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(invoiceRequestCommandMapper.toRefundCommand(eq("fact-r"), any(RefundRequest.class), eq("user-fac")))
                .thenReturn(new RefundPaymentCommand("fact-r", "user-fac", ModePaiement.ESPECES,
                        new BigDecimal("50.00"), null, null));
        when(refundPaymentUseCase.execute(any(RefundPaymentCommand.class)))
                .thenReturn(Facture.builder().id("fact-r").numeroFacture("FAC-R").build());

        mockMvc.perform(post("/api/factures/fact-r/remboursement")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-r"));

        verify(refundPaymentUseCase).execute(new RefundPaymentCommand("fact-r", "user-fac", ModePaiement.ESPECES,
                new BigDecimal("50.00"), null, null));
    }

    @Test
    void rembourserFactureShouldReturn400WhenBodyInvalid() throws Exception {
        RefundRequest invalid = new RefundRequest(null, null, null, null);

        mockMvc.perform(post("/api/factures/fact-r-invalid/remboursement")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(invalid)))
                .andExpect(status().isBadRequest());

        verify(refundPaymentUseCase, never()).execute(any());
    }

    @Test
    void rembourserFactureShouldReturn409WhenServiceThrowsConflict() throws Exception {
        RefundRequest request = RefundRequest.builder()
                .modePaiement(ModePaiement.ESPECES)
                .montant(new BigDecimal("100.00"))
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(invoiceRequestCommandMapper.toRefundCommand(eq("fact-conflict-r"), any(RefundRequest.class), eq("user-fac")))
                .thenReturn(new RefundPaymentCommand("fact-conflict-r", "user-fac", ModePaiement.ESPECES,
                        new BigDecimal("100.00"), null, null));
        when(refundPaymentUseCase.execute(any(RefundPaymentCommand.class)))
                .thenThrow(new ConflictException("Conflit remboursement"));

        mockMvc.perform(post("/api/factures/fact-conflict-r/remboursement")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.message").value("Conflit remboursement"));
    }

    @Test
    void uploadFactureShouldUseCurrentUser() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "facture.png",
                MediaType.IMAGE_PNG_VALUE,
                "img-bytes".getBytes()
        );

        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        when(factureService.uploadFacture(eq("fact-6"), any(), eq("user-fac")))
                .thenReturn(FactureResponse.builder().id("fact-6").numeroFacture("FAC-006").build());

        mockMvc.perform(multipart("/api/factures/fact-6/upload").file(file))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-6"));

        verify(factureService).uploadFacture(eq("fact-6"), any(), eq("user-fac"));
    }

    @Test
    void getFactureShouldReturnFacture() throws Exception {
        when(factureService.getFactureById("fact-7"))
                .thenReturn(FactureResponse.builder().id("fact-7").numeroFacture("FAC-007").build());

        mockMvc.perform(get("/api/factures/fact-7"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value("fact-7"));

        verify(factureService).getFactureById("fact-7");
    }

    @Test
    void getFactureShouldReturn404WhenNotFound() throws Exception {
        when(factureService.getFactureById("fact-404"))
                .thenThrow(new NotFoundException("Facture introuvable"));

        mockMvc.perform(get("/api/factures/fact-404"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Facture introuvable"));
    }

    @Test
    void getFactureDocumentShouldReturnBinaryPayload() throws Exception {
        byte[] payload = "pdf-bytes".getBytes();
        when(factureService.getFactureDocument("fact-doc"))
                .thenReturn(new FactureService.FactureDocumentPayload(
                        "facture-doc.pdf",
                        MediaType.APPLICATION_PDF_VALUE,
                        payload
                ));

        mockMvc.perform(get("/api/factures/fact-doc/document"))
                .andExpect(status().isOk())
                .andExpect(header().string("Content-Type", MediaType.APPLICATION_PDF_VALUE))
                .andExpect(header().string("Content-Disposition", containsString("facture-doc.pdf")))
                .andExpect(content().bytes(payload));

        verify(factureService).getFactureDocument("fact-doc");
    }

    @Test
    void getFactureDocumentShouldReturn404WhenMissing() throws Exception {
        when(factureService.getFactureDocument("fact-doc-404"))
                .thenThrow(new NotFoundException("Document introuvable"));

        mockMvc.perform(get("/api/factures/fact-doc-404/document"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Document introuvable"));

        verify(factureService).getFactureDocument("fact-doc-404");
    }
    @Test
    void listFacturesShouldReturnArrayWithoutPagingParams() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-8").numeroFacture("FAC-008").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(factureService.listerFactures(0, 10, null, null, null, null, null, null, null)).thenReturn(paged);

        mockMvc.perform(get("/api/factures"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-8"));

        verify(factureService).listerFactures(0, 10, null, null, null, null, null, null, null);
    }

    @Test
    void listFacturesShouldReturnPagedResponseWithParams() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-9").numeroFacture("FAC-009").build()))
                .page(0)
                .pageSize(5)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(factureService.listerFactures(0, 5, "PAYEE", null, null, null, null, null, null)).thenReturn(paged);

        mockMvc.perform(get("/api/factures?page=0&pageSize=5&statut=PAYEE"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-9"))
                .andExpect(jsonPath("$.totalElements").value(1));

        verify(factureService).listerFactures(0, 5, "PAYEE", null, null, null, null, null, null);
    }

    @Test
    void listFacturesShouldScopePagedResponseForAgent() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-agent").agentId("agent-1").numeroFacture("FAC-AG").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-1");
        when(factureService.listerFacturesPourAgent("agent-1", 0, 10, null, "VENTE", null, "payment", null, null, null))
                .thenReturn(paged);

        mockMvc.perform(get("/api/factures?page=0&pageSize=10&type=VENTE&source=payment"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-agent"))
                .andExpect(jsonPath("$.totalElements").value(1));

        verify(factureService).listerFacturesPourAgent("agent-1", 0, 10, null, "VENTE", null, "payment", null, null, null);
        verify(factureService, never()).listerFactures(0, 10, null, "VENTE", null, "payment", null, null);
    }

    @Test
    void listFacturesShouldUseTypeAndNatureFiltersWhenProvided() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-10").numeroFacture("FAC-010").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(factureService.listerFactures(0, 10, null, "ACHAT", "HORS_STOCK", null, null, null, null)).thenReturn(paged);

        mockMvc.perform(get("/api/factures?page=0&pageSize=10&type=ACHAT&nature=HORS_STOCK"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-10"));

        verify(factureService).listerFactures(0, 10, null, "ACHAT", "HORS_STOCK", null, null, null, null);
    }

    @Test
    void listFacturesShouldSearchByNumeroFacture() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-search").numeroFacture("FAC-SRCH").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(factureService.listerFactures(0, 10, null, null, null, null, null, null, "SRCH")).thenReturn(paged);

        mockMvc.perform(get("/api/factures?search=SRCH"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-search"));

        verify(factureService).listerFactures(0, 10, null, null, null, null, null, null, "SRCH");
    }

    @Test
    void listFacturesShouldSearchWithFilters() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-sf").numeroFacture("FAC-001").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(factureService.listerFactures(0, 10, "PAYEE", "VENTE", null, null, null, null, "FAC-001")).thenReturn(paged);

        mockMvc.perform(get("/api/factures?page=0&pageSize=10&statut=PAYEE&type=VENTE&search=FAC-001"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-sf"));

        verify(factureService).listerFactures(0, 10, "PAYEE", "VENTE", null, null, null, null, "FAC-001");
    }

    @Test
    void listFacturesScopeAgentShouldSearch() throws Exception {
        PagedResponse<FactureResponse> paged = PagedResponse.<FactureResponse>builder()
                .content(List.of(FactureResponse.builder().id("fact-as").numeroFacture("FAC-AS").build()))
                .page(0)
                .pageSize(10)
                .totalElements(1L)
                .totalPages(1)
                .hasNext(false)
                .hasPrevious(false)
                .build();

        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(currentUserProvider.hasRole("AGENT")).thenReturn(true);
        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-1");
        when(factureService.listerFacturesPourAgent("agent-1", 0, 10, null, null, null, null, null, null, "AGENT-SRCH"))
                .thenReturn(paged);

        mockMvc.perform(get("/api/factures?search=AGENT-SRCH"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.content[0].id").value("fact-as"));

        verify(factureService).listerFacturesPourAgent("agent-1", 0, 10, null, null, null, null, null, null, "AGENT-SRCH");
    }

    @Test
    void listPaiementsShouldUseFactureIdAndReturnHistory() throws Exception {
        when(factureService.listerPaiements("fact-pay"))
                .thenReturn(List.of(
                        PaiementFactureResponse.builder()
                                .userId("user-1")
                                .montant(new BigDecimal("12.500"))
                                .build()
                ));

        mockMvc.perform(get("/api/factures/fact-pay/paiements"))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$[0].userId").value("user-1"))
                .andExpect(jsonPath("$[0].montant").value(12.5));

        verify(factureService).listerPaiements("fact-pay");
    }

    @Test
    void deleteFactureShouldUseCurrentUser() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");

        mockMvc.perform(delete("/api/factures/fact-del"))
                .andExpect(status().isNoContent());

        verify(factureService).supprimerFacture("fact-del", "user-fac");
    }

    @Test
    void deleteFactureShouldReturn404WhenNotFound() throws Exception {
        when(currentUserProvider.getCurrentUserId()).thenReturn("user-fac");
        doThrow(new NotFoundException("Facture introuvable"))
                .when(factureService)
                .supprimerFacture("fact-del-404", "user-fac");

        mockMvc.perform(delete("/api/factures/fact-del-404"))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.message").value("Facture introuvable"));
    }


    @Test
    void createFactureShouldAllowAchatWithoutLinesForAgentWhenAmountProvided() throws Exception {
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("FAC-HS-001")
                .fournisseurId("00000000-0000-0000-0000-000000000001")
                .dateEmission(LocalDate.now())
                .lignes(List.of())
                .montantTTC(new BigDecimal("120.000"))
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-user");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);
        when(invoiceRequestCommandMapper.toCreateCommand(any(CreateFactureRequest.class), eq("agent-user"), eq(false)))
                .thenReturn(new CreateInvoiceCommand(Facture.builder().id("fact-hs-1").numeroFacture("FAC-HS-001").build(),
                        null, null, new BigDecimal("120.000"), false, "agent-user", false));
        when(createInvoiceUseCase.execute(any(CreateInvoiceCommand.class)))
                .thenReturn(Facture.builder().id("fact-hs-1").numeroFacture("FAC-HS-001").build());

        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isCreated())
                .andExpect(jsonPath("$.id").value("fact-hs-1"));

        verify(createInvoiceUseCase).execute(any(CreateInvoiceCommand.class));
    }

    @Test
    void createFactureShouldReturn403WhenAchatLinesAreNotStockLinkedForAgent() throws Exception {
        CreateFactureRequest request = CreateFactureRequest.builder()
                .typeFacture(TypeFacture.ACHAT)
                .numeroFacture("FAC-HS-002")
                .fournisseurId("00000000-0000-0000-0000-000000000001")
                .dateEmission(LocalDate.now())
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .nomProduit("Consommation service")
                                .quantite(1d)
                                .prixUnitaire(new BigDecimal("120.000"))
                                .build()
                ))
                .build();

        when(currentUserProvider.getCurrentUserId()).thenReturn("agent-user");
        when(currentUserProvider.hasRole("ADMIN")).thenReturn(false);

        mockMvc.perform(post("/api/factures")
                        .contentType(MediaType.APPLICATION_JSON)
                        .content(objectMapper.writeValueAsString(request)))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.message").value("Facture ACHAT agent avec lignes: au moins une ligne doit etre liee a un produit stock"));

        verify(createInvoiceUseCase, never()).execute(any());
    }
    @Test
    void uploadFactureShouldReturn400ForUnsupportedFileType() throws Exception {
        MockMultipartFile file = new MockMultipartFile(
                "file",
                "facture.txt",
                MediaType.TEXT_PLAIN_VALUE,
                "invalid".getBytes()
        );

        mockMvc.perform(multipart("/api/factures/fact-6/upload").file(file))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.message").value("Type de fichier non supporte"));

        verify(factureService, never()).uploadFacture(any(), any(), any());
    }
    private CreateFactureRequest buildCreateRequest(String numero) {
        return CreateFactureRequest.builder()
                .typeFacture(TypeFacture.VENTE)
                .numeroFacture(numero)
                .fournisseur("Fournisseur Test")
                .dateEmission(LocalDate.now())
                .lignes(List.of(
                        LigneFactureRequest.builder()
                                .produitId("prod-1")
                                .nomProduit("Produit 1")
                                .quantite(2.0)
                                .unite("piece")
                                .prixUnitaire(new BigDecimal("10.00"))
                                .build()
                ))
                .build();
    }
}
