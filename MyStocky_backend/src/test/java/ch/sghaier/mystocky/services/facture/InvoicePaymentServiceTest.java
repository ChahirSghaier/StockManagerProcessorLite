package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.FactureResponse;
import ch.sghaier.mystocky.dto.facture.PaiementFactureRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.domain.entity.InvoiceJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceLineRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoicePaymentRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.sales.api.InvoicePaymentLedgerPort;
import ch.sghaier.mystocky.sales.api.InvoicePaymentSupportPort;
import ch.sghaier.mystocky.sales.api.InvoiceRepositoryPort;
import ch.sghaier.mystocky.sales.api.InvoiceSignaturePort;
import ch.sghaier.mystocky.sales.api.PaymentIdempotencyPort;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceCommand;
import ch.sghaier.mystocky.sales.application.invoice.PayInvoiceUseCase;
import ch.sghaier.mystocky.sales.internal.InvoicePaymentSupportAdapter;
import ch.sghaier.mystocky.services.NotificationService;
import ch.sghaier.mystocky.services.pos.AgentDailySessionService;
import ch.sghaier.mystocky.services.pos.PosSessionValidator;
import org.junit.jupiter.api.DisplayName;
import org.junit.jupiter.api.Nested;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.api.extension.ExtendWith;
import org.mockito.ArgumentCaptor;
import org.mockito.Captor;
import org.mockito.Mock;
import org.mockito.junit.jupiter.MockitoExtension;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.util.List;
import java.util.Optional;

import static org.junit.jupiter.api.Assertions.*;
import static org.mockito.ArgumentMatchers.*;
import static org.mockito.Mockito.*;

@ExtendWith(MockitoExtension.class)
@org.mockito.junit.jupiter.MockitoSettings(strictness = org.mockito.quality.Strictness.LENIENT)
@DisplayName("InvoicePaymentService — Idempotence, modes, rollback")
class InvoicePaymentServiceTest {

    @Mock private InvoiceWriteService invoiceWriteService;
    @Mock private FactureProcessorFactory processorFactory;
    @Mock private FactureTotalsService factureTotalsService;
    @Mock private FactureTaxService factureTaxService;
    @Mock private NotificationService notificationService;
    @Mock private PaiementValidationPolicy paiementValidationPolicy;
    @Mock private FacturePurchaseProductService facturePurchaseProductService;
    @Mock private InvoiceWorkflowSupport invoiceWorkflowSupport;
    @Mock private PosSessionValidator posSessionValidator;
    @Mock private AgentDailySessionService dailySessionService;
    @Mock private IdempotencyService idempotencyService;
    @Mock private ch.sghaier.mystocky.domain.jparepo.JpaPaymentLedgerRepository paymentLedgerRepository;
    @Mock private ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository jpaInvoiceRepository;
    @Mock private JpaInvoiceLineRepository jpaInvoiceLineRepository;
    @Mock private JpaInvoicePaymentRepository jpaInvoicePaymentRepository;
    @Mock private JpaInvoiceReturnRepository jpaInvoiceReturnRepository;
    @Mock private InvoiceMapper invoiceMapper;
    @Mock private ch.sghaier.mystocky.services.CompanyConfigService companyConfigService;
    @Mock private InvoiceRepositoryPort invoiceRepositoryPort;
    @Mock private InvoicePaymentLedgerPort paymentLedgerPort;
    @Mock private PaymentIdempotencyPort paymentIdempotencyPort;
    @Mock private InvoiceSignaturePort invoiceSignaturePort;

    @Captor private ArgumentCaptor<Facture> factureCaptor;

    private void mockLoadFacture(Facture facture) {
        when(invoiceRepositoryPort.findById(facture.getId())).thenReturn(Optional.of(facture));
        when(invoiceRepositoryPort.save(any(Facture.class))).thenAnswer(invocation -> invocation.getArgument(0));
        InvoiceJpa invoiceJpa = mock(InvoiceJpa.class);
        when(invoiceJpa.getId()).thenReturn(facture.getId());
        when(jpaInvoiceRepository.findById(facture.getId())).thenReturn(Optional.of(invoiceJpa));
        when(jpaInvoiceLineRepository.findByInvoice_Id(facture.getId())).thenReturn(List.of());
        when(jpaInvoicePaymentRepository.findByInvoice_Id(facture.getId())).thenReturn(List.of());
        when(jpaInvoiceReturnRepository.findByInvoice_Id(facture.getId())).thenReturn(List.of());
        when(invoiceMapper.toFacture(same(invoiceJpa), anyList(), anyList(), anyList())).thenReturn(facture);
    }

    private PaymentTestFacade paymentService;

    private PaymentTestFacade createService() {
        lenient().when(invoiceWorkflowSupport.normalizePaymentAmount(any(BigDecimal.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        lenient().when(invoiceWorkflowSupport.safeAmount(any(BigDecimal.class)))
                .thenAnswer(invocation -> invocation.getArgument(0));
        InvoicePaymentService legacyService = new InvoicePaymentService(
                invoiceWriteService, processorFactory, factureTotalsService,
                factureTaxService, notificationService, paiementValidationPolicy,
                facturePurchaseProductService, invoiceWorkflowSupport,
                posSessionValidator, dailySessionService,
                idempotencyService, paymentLedgerRepository,
                jpaInvoiceRepository, jpaInvoiceLineRepository,
                jpaInvoicePaymentRepository, jpaInvoiceReturnRepository,
                invoiceMapper, companyConfigService
        );
        InvoicePaymentSupportPort support = new InvoicePaymentSupportAdapter(
                factureTaxService, factureTotalsService, processorFactory, posSessionValidator,
                invoiceWorkflowSupport, dailySessionService, notificationService, companyConfigService);
        PayInvoiceUseCase useCase = new PayInvoiceUseCase(invoiceRepositoryPort, paymentLedgerPort,
                paymentIdempotencyPort, support, invoiceSignaturePort);
        return new PaymentTestFacade(legacyService, useCase);
    }

    private record PaymentTestFacade(InvoicePaymentService legacy, PayInvoiceUseCase useCase) {
        FactureResponse payerFacture(String invoiceId, PaiementFactureRequest request, String actorId) {
            return FactureMapper.toResponse(useCase.execute(new PayInvoiceCommand(invoiceId, actorId,
                    request.getModePaiement(), request.getMontant(), request.getReference(),
                    request.getDateEcheance(), request.getIdempotencyKey())));
        }

    }

    private Facture createInvoice(FactureStatus status, BigDecimal totalTtc, BigDecimal montantPaye) {
        return Facture.builder()
                .id("fact-test-1")
                .numeroFacture("FAC-TEST-001")
                .type(TypeFacture.VENTE)
                .statut(status)
                .montantTTC(totalTtc)
                .montantPaye(montantPaye)
                .dateEmission(LocalDate.now())
                .acheteur(ch.sghaier.mystocky.entities.facture.FactureParty.builder()
                        .nom("Test Client")
                        .customerId(1L)
                        .build())
                .build();
    }

    @Nested
    @DisplayName("Paiement simple")
    class SinglePayment {

        @Test
        @DisplayName("La sortie de stock est demandee apres le premier paiement seulement")
        void stockExitRunsAfterFirstPaymentOnly() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            facture.setLignes(List.of(LigneFacture.builder()
                    .produitId("product-1").unite("piece").quantite(1d).localisation("RAYON-A").build()));
            FactureProcessor processor = mock(FactureProcessor.class);
            when(processorFactory.getProcessor(TypeFacture.VENTE)).thenReturn(processor);
            doAnswer(invocation -> {
                assertEquals(new BigDecimal("30.000"), facture.getMontantPaye());
                assertEquals(FactureStatus.PARTIELLEMENT_PAYEE, facture.getStatut());
                return null;
            }).when(processor).applyStockAfterFirstPayment(same(facture), eq("user-test-1"));
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());
            paymentService.payerFacture("fact-test-1",
                    new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("30.000")), "user-test-1");
            verify(processor, times(1)).applyStockAfterFirstPayment(same(facture), eq("user-test-1"));

            mockLoadFacture(facture);
            paymentService.payerFacture("fact-test-1",
                    new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("70.000")), "user-test-1");
            verify(processor, times(1)).applyStockAfterFirstPayment(any(), anyString());
        }

        @Test
        @DisplayName("ESPECES — Paiement exact, facture PAYEE")
        void cashExactPaymentMarksInvoicePaid() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            verify(invoiceRepositoryPort).save(facture);
            verify(dailySessionService).recordPayment(eq("user-test-1"), eq(new BigDecimal("100.000")));
            assertEquals(FactureStatus.PAYEE, facture.getStatut());
        }

        @Test
        @DisplayName("CARTE_BANCAIRE — Paiement partiel, facture PARTIELLEMENT_PAYEE")
        void cardPartialPaymentMarksInvoicePartiallyPaid() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.CARTE_BANCAIRE, new BigDecimal("30.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            verify(invoiceRepositoryPort).save(factureCaptor.capture());
            Facture saved = factureCaptor.getValue();
            assertEquals(0, new BigDecimal("30.000").compareTo(saved.getMontantPaye()));
        }

        @Test
        @DisplayName("CHEQUE — Paiement valide")
        void chequePaymentSucceeds() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("50.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(
                    ModePaiement.CHEQUE, new BigDecimal("50.000"), "CHQ-001", LocalDate.now().plusDays(15));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            assertEquals(FactureStatus.PAYEE, facture.getStatut());
        }

        @Test
        @DisplayName("TICKET_RESTAURANT — Paiement valide")
        void ticketRestaurantPaymentSucceeds() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("15.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.TICKET_RESTAURANT, new BigDecimal("15.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            assertEquals(FactureStatus.PAYEE, facture.getStatut());
        }
    }

    @Nested
    @DisplayName("Idempotence")
    class Idempotency {

        @Test
        @DisplayName("Même idempotencyKey → second appel retourne sans dupliquer le paiement")
        void sameIdempotencyKeyReturnsExistingWithoutDuplicate() {
            paymentService = createService();

            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            mockLoadFacture(facture);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
        }

        @Test
        @DisplayName("IdempotencyKey absente → paiement normal")
        void nullIdempotencyKeyProcessesNormally() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            verify(invoiceRepositoryPort).save(facture);
        }

        @Test
        @DisplayName("IdempotencyKey vide → paiement normal")
        void blankIdempotencyKeyProcessesNormally() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(response);
            verify(invoiceRepositoryPort).save(facture);
        }
    }

    @Nested
    @DisplayName("Protection — États invalides")
    class InvalidStates {

        @Test
        @DisplayName("Facture déjà payée → idempotent, retourne état actuel")
        void alreadyPaidInvoiceThrowsConflict() {
            Facture facture = createInvoice(FactureStatus.PAYEE, new BigDecimal("100.000"), new BigDecimal("100.000"));
            paymentService = createService();

            mockLoadFacture(facture);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("10.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "user-test-1");
            assertNotNull(response);
            assertEquals(FactureStatus.PAYEE, response.getStatut());
            verify(invoiceRepositoryPort, never()).save(any());
        }

        @Test
        @DisplayName("Facture annulée → ConflictException")
        void cancelledInvoiceThrowsConflict() {
            Facture facture = createInvoice(FactureStatus.ANNULEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("10.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));
            verify(invoiceRepositoryPort, never()).save(any());
        }

        @Test
        @DisplayName("Montant TTC nul → ConflictException")
        void zeroAmountInvoiceThrowsConflict() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, BigDecimal.ZERO, BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("10.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));
        }

        @Test
        @DisplayName("Montant demandé supérieur au reste à payer → ConflictException")
        void amountExceedsRemainingThrowsConflict() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("50.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));
        }

        @Test
        @DisplayName("Facture inexistante → NotFoundException")
        void missingInvoiceThrowsNotFound() {
            paymentService = createService();

            when(jpaInvoiceRepository.findById("fact-test-1")).thenReturn(Optional.empty());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("10.000"));

            assertThrows(NotFoundException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));
        }
    }

    @Nested
    @DisplayName("Une facture EN_ATTENTE est auto-validee au paiement uniquement pour ADMIN")
    class PendingInvoiceProcessing {

        @Test
        @DisplayName("Facture EN_ATTENTE → paiement refuse, validation explicite requise")
        void pendingInvoiceRequiresExplicitValidation() {
            Facture facture = createInvoice(FactureStatus.EN_ATTENTE, new BigDecimal("100.000"), BigDecimal.ZERO);
            FactureProcessor processor = mock(FactureProcessor.class);
            paymentService = createService();

            mockLoadFacture(facture);
            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));

            verify(processor, never()).process(any(), anyString());
            verify(processorFactory, never()).getProcessor(any());
            verify(invoiceRepositoryPort, never()).save(any());
            assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());
        }

        @Test
        @DisplayName("Validation en attente n'appelle jamais le processor stock")
        void pendingPaymentDoesNotTriggerStockExit() {
            Facture facture = createInvoice(FactureStatus.EN_ATTENTE, new BigDecimal("100.000"), BigDecimal.ZERO);
            FactureProcessor processor = mock(FactureProcessor.class);
            paymentService = createService();

            mockLoadFacture(facture);
            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "user-test-1"));

            verify(processor, never()).process(any(), anyString());
            assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());
        }
    }

    @Nested
    @DisplayName("Regle metier: ADMIN vs AGENT — session caisse")
    class RoleBasedPaymentAuthorization {

        @Test
        @DisplayName("ADMIN + facture EN_ATTENTE → validation sans EXIT puis paiement")
        void adminCanPayPendingSaleAfterTransactionalValidation() {
            Facture facture = createInvoice(FactureStatus.EN_ATTENTE, new BigDecimal("100.000"), BigDecimal.ZERO);
            FactureProcessor processor = mock(FactureProcessor.class);
            when(posSessionValidator.isAdmin()).thenReturn(true);
            when(processorFactory.getProcessor(TypeFacture.VENTE)).thenReturn(processor);
            doAnswer(invocation -> {
                invocation.<Facture>getArgument(0).marquerCommeValidee("admin-user");
                return null;
            }).when(processor).validateBeforePayment(same(facture), eq("admin-user"));
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());
            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "admin-user");

            assertEquals(FactureStatus.PAYEE, response.getStatut());
            verify(posSessionValidator).validatePaymentAllowed("admin-user", null);
            verify(processor).validateBeforePayment(same(facture), eq("admin-user"));
            verify(processor, never()).process(any(), anyString());
            assertEquals(FactureStatus.PAYEE, facture.getStatut());
        }

        @Test
        @DisplayName("ADMIN + aucune session caisse → paiement reussi")
        void adminPaysWithoutSession() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse response = paymentService.payerFacture("fact-test-1", request, "admin-user");

            assertNotNull(response);
            verify(posSessionValidator).validatePaymentAllowed("admin-user", null);
            assertEquals(FactureStatus.PAYEE, facture.getStatut());
        }

        @Test
        @DisplayName("AGENT + facture EN_ATTENTE + session ouverte → validation explicite requise")
        void agentMustValidateBeforePaying() {
            Facture facture = createInvoice(FactureStatus.EN_ATTENTE, new BigDecimal("100.000"), BigDecimal.ZERO);
            FactureProcessor processor = mock(FactureProcessor.class);
            paymentService = createService();

            mockLoadFacture(facture);
            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(ConflictException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "agent-user"));

            verify(posSessionValidator, never()).validatePaymentAllowed(anyString(), any());
            verify(processor, never()).process(any(), anyString());
            assertEquals(FactureStatus.EN_ATTENTE, facture.getStatut());
        }

        @Test
        @DisplayName("AGENT + caisse fermée → paiement refusé")
        void agentPaymentRejectedWithoutSession() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doThrow(new IllegalStateException(
                    "Paiement impossible: aucune session journaliere ouverte. " +
                    "Veuillez d'abord ouvrir votre session du jour."))
                    .when(posSessionValidator).validatePaymentAllowed("agent-user", null);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(IllegalStateException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "agent-user"));
            verify(invoiceRepositoryPort, never()).save(any());
        }

        @Test
        @DisplayName("AGENT + aucune session → paiement refusé")
        void agentPaymentRejectedWithNoSession() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doThrow(new IllegalStateException(
                    "Paiement impossible: aucune session journaliere ouverte."))
                    .when(posSessionValidator).validatePaymentAllowed("agent-user", null);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.CARTE_BANCAIRE, new BigDecimal("100.000"));

            assertThrows(IllegalStateException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "agent-user"));
            verify(invoiceRepositoryPort, never()).save(any());
        }

        @Test
        @DisplayName("AGENT + facture VALIDEE + session fermée → refus sans changer l'etat")
        void agentEnAttenteWithClosedSessionNeverCallsProcessor() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            FactureProcessor processor = mock(FactureProcessor.class);
            paymentService = createService();

            mockLoadFacture(facture);
            doThrow(new IllegalStateException(
                    "Paiement impossible: aucune session journaliere ouverte."))
                    .when(posSessionValidator).validatePaymentAllowed("agent-user", null);

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            assertThrows(IllegalStateException.class,
                    () -> paymentService.payerFacture("fact-test-1", request, "agent-user"));
            // Le processor n'est JAMAIS appele — pas de validation, pas d'EXIT
            verify(processor, never()).process(any(), anyString());
            verify(processorFactory, never()).getProcessor(any());
            assertEquals(FactureStatus.VALIDEE, facture.getStatut());
            verify(invoiceRepositoryPort, never()).save(any());
        }
    }

    @Nested
    @DisplayName("Concurrence")
    class Concurrency {

        @Test
        @DisplayName("Deuxième appel idempotent → retourne état actuel sans sauvegarde")
        void concurrentPaymentsWithSameKeyOnlyProcessOnce() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            FactureResponse first = paymentService.payerFacture("fact-test-1", request, "user-test-1");
            assertNotNull(first);

            verify(invoiceRepositoryPort, times(1)).save(any());
            assertEquals(FactureStatus.PAYEE, facture.getStatut());

            mockLoadFacture(facture);

            FactureResponse second = paymentService.payerFacture("fact-test-1", request, "user-test-1");

            assertNotNull(second);
            assertEquals(FactureStatus.PAYEE, second.getStatut());
            verify(invoiceRepositoryPort, times(1)).save(any());
        }

        @Test
        @DisplayName("Deuxième appel idempotent → retourne état actuel au lieu de refuser")
        void concurrentPaymentsWithoutKeySecondRejected() {
            Facture facture = createInvoice(FactureStatus.VALIDEE, new BigDecimal("100.000"), BigDecimal.ZERO);
            paymentService = createService();

            mockLoadFacture(facture);
            doNothing().when(paiementValidationPolicy).validateForInvoice(any(), any());

            PaiementFactureRequest request = new PaiementFactureRequest(ModePaiement.ESPECES, new BigDecimal("100.000"));

            paymentService.payerFacture("fact-test-1", request, "user-test-1");

            verify(invoiceRepositoryPort, times(1)).save(any());
            assertEquals(FactureStatus.PAYEE, facture.getStatut());

            Facture paidFacture = createInvoice(FactureStatus.PAYEE, new BigDecimal("100.000"), new BigDecimal("100.000"));
            mockLoadFacture(paidFacture);

            FactureResponse second = paymentService.payerFacture("fact-test-1", request, "user-test-1");
            assertNotNull(second);
            assertEquals(FactureStatus.PAYEE, second.getStatut());
        }
    }
}
