package ch.sghaier.mystocky.sales.internal;

import ch.sghaier.mystocky.domain.entity.InvoiceReturnJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceRepository;
import ch.sghaier.mystocky.domain.jparepo.JpaInvoiceReturnRepository;
import ch.sghaier.mystocky.entities.facture.RetourFacture;
import ch.sghaier.mystocky.exception.NotFoundException;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.mappers.InvoiceMapper;
import ch.sghaier.mystocky.sales.api.PurchaseInvoiceReturnPersistencePort;
import java.time.LocalDateTime;
import java.util.Optional;
import org.springframework.stereotype.Component;
import org.springframework.transaction.annotation.Transactional;

@Component
public class JpaPurchaseInvoiceReturnPersistenceAdapter implements PurchaseInvoiceReturnPersistencePort {
    private final JpaInvoiceRepository invoices;
    private final JpaInvoiceReturnRepository returns;
    private final InvoiceMapper mapper;

    public JpaPurchaseInvoiceReturnPersistenceAdapter(JpaInvoiceRepository invoices,
                                                      JpaInvoiceReturnRepository returns,
                                                      InvoiceMapper mapper) {
        this.invoices = invoices;
        this.returns = returns;
        this.mapper = mapper;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<RetourFacture> find(String invoiceId, String returnId) {
        return returns.findByReturnId(returnId).map(entity -> {
            if (!invoiceId.equals(entity.getInvoiceId())) {
                throw new ConflictException("Clé d'idempotence déjà utilisée par une autre facture");
            }
            return mapper.toRetourFactures(java.util.List.of(entity)).get(0);
        });
    }

    @Override
    @Transactional
    public void save(String invoiceId, RetourFacture returned) {
        InvoiceReturnJpa entity = new InvoiceReturnJpa();
        entity.setInvoice(invoices.getReferenceById(invoiceId));
        entity.setReturnId(returned.getId());
        entity.setLineIndex(returned.getLigneIndex());
        entity.setStockMovementId(returned.getStockMovementId());
        entity.setProductId(returned.getProduitId());
        entity.setNomProduit(returned.getNomProduit());
        entity.setUnite(returned.getUnite());
        entity.setQuantite(returned.getQuantite());
        entity.setLocalisation(returned.getLocalisation());
        entity.setMotif(returned.getMotif());
        entity.setUserId(returned.getUserId());
        entity.setDateRetour(returned.getDateRetour());
        entity.setActif(Boolean.TRUE);
        returns.saveAndFlush(entity);
    }

    @Override
    @Transactional
    public void cancel(String invoiceId, String returnId, String actorId, String reason,
                       String cancellationMovementId) {
        InvoiceReturnJpa entity = returns.findByInvoice_IdAndReturnId(invoiceId, returnId)
                .orElseThrow(() -> new NotFoundException("Retour introuvable : " + returnId));
        entity.setActif(Boolean.FALSE);
        entity.setAnnuleParUserId(actorId);
        entity.setMotifAnnulation(reason);
        entity.setDateAnnulation(LocalDateTime.now());
        entity.setCancellationMovementId(cancellationMovementId);
        returns.saveAndFlush(entity);
    }
}
