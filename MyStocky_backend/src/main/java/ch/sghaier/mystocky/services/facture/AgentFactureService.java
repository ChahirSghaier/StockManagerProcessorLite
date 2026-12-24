package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.dto.facture.CreateFactureAgentRequest;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.repositories.FactureRepository;
// Phase B: Removed NotificationService - notification module removed
import lombok.RequiredArgsConstructor;
import lombok.extern.slf4j.Slf4j;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

import java.math.BigDecimal;
import java.math.RoundingMode;
import java.time.LocalDateTime;

@Service
@RequiredArgsConstructor
@Slf4j
public class AgentFactureService {

    private static final BigDecimal DEFAULT_TVA_RATE = new BigDecimal("0.19");

    private final FactureRepository factureRepository;
    // Phase B: Removed NotificationService field - notification module removed
    private final FactureProcessorFactory processorFactory;
    private final FactureDigitalSignatureService factureDigitalSignatureService;
    private final FactureTotalsService factureTotalsService;
    private final FactureTaxService factureTaxService;

    public Facture creerDepuisSaisie(CreateFactureAgentRequest request, String agentId) {
        Facture facture = Facture.fromAgentRequest(request, agentId);

        BigDecimal taux = Boolean.TRUE.equals(request.getTvaIncluse())
                ? normalizeTvaRate(request.getTauxTva())
                : BigDecimal.ZERO;

        factureTaxService.prepareForAgentRequest(facture, Boolean.TRUE.equals(request.getTvaIncluse()), taux);
        factureTotalsService.refreshPersistentTotals(facture, taux);
        facture.setNature(FactureNatureRules.resolve(facture.getType(), facture.getLignes()));

        FactureProcessor processor = processorFactory.getProcessor(facture.getType());
        processor.validateBeforePayment(facture, agentId);

        factureDigitalSignatureService.refreshSignature(facture, agentId, "AGENT_CREATE_FACTURE");
        Facture saved = factureRepository.save(facture);
        // Phase B: Removed notificationService call - notification module removed
        return saved;
    }

    public Facture uploaderEtValider(String factureId, MultipartFile fichier) throws Exception {
        Facture facture = factureRepository.findById(factureId)
                .orElseThrow(() -> new NotFoundException("Facture introuvable"));

        facture.setDocumentScanne(fichier.getBytes());

        // OCR module removed in SMP Lite - document upload only
        if (facture.getStatut() == null) {
            facture.setStatut(FactureStatus.EN_ATTENTE);
        }

        facture.setNature(FactureNatureRules.resolve(facture.getType(), facture.getLignes()));
        facture.setDateModification(LocalDateTime.now());
        factureDigitalSignatureService.refreshSignature(facture, facture.getAgentId(), "AGENT_UPLOAD_DOCUMENT");
        return factureRepository.save(facture);
    }

    private BigDecimal normalizeTvaRate(Double tauxTva) {
        if (tauxTva == null) {
            return DEFAULT_TVA_RATE;
        }

        BigDecimal value = BigDecimal.valueOf(tauxTva);
        if (value.compareTo(BigDecimal.ZERO) < 0) {
            throw new IllegalArgumentException("Taux TVA invalide");
        }

        // Accepte 19 ou 0.19 en entree.
        if (value.compareTo(BigDecimal.ONE) > 0) {
            return value.divide(new BigDecimal("100"), 6, RoundingMode.HALF_UP);
        }
        return value;
    }
}



