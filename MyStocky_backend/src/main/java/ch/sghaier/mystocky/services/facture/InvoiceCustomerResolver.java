package ch.sghaier.mystocky.services.facture;

import ch.sghaier.mystocky.domain.entity.CustomerJpa;
import ch.sghaier.mystocky.domain.jparepo.JpaCustomerRepository;
import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.exception.NotFoundException;
import org.springframework.stereotype.Service;

@Service
public class InvoiceCustomerResolver {
    private final JpaCustomerRepository customers;

    public InvoiceCustomerResolver(JpaCustomerRepository customers) {
        this.customers = customers;
    }

    public void resolve(Facture invoice) {
        if (invoice == null || !TypeFacture.VENTE.equals(invoice.getType())
                || invoice.getAcheteur() == null || invoice.getAcheteur().getCustomerId() == null) return;

        Long customerId = invoice.getAcheteur().getCustomerId();
        CustomerJpa customer = customers.findById(customerId)
                .filter(entity -> Boolean.TRUE.equals(entity.getActive()))
                .orElseThrow(() -> new NotFoundException("Client CRM introuvable ou inactif : " + customerId));
        invoice.getAcheteur().setNom(customer.getFullName());
    }
}
