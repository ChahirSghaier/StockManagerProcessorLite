package ch.sghaier.mystocky.services.dashboard;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.services.facture.InvoiceQueryService;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import lombok.RequiredArgsConstructor;
import org.springframework.stereotype.Service;

import java.math.BigDecimal;
import java.time.LocalDate;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Objects;

@Service
@RequiredArgsConstructor
public class DashboardSalesQueryService {

    private static final int MAX_DASHBOARD_FACTURES = 5000;

    private final InvoiceQueryService invoiceQueryService;

    public List<Facture> loadFacturesForDashboard() {
        List<Facture> factures = invoiceQueryService.loadRecentFactures(MAX_DASHBOARD_FACTURES);
        return factures == null ? List.of() : factures;
    }

    public boolean isSalesInvoice(Facture facture) {
        return facture != null && facture.getType() == TypeFacture.VENTE;
    }

    public boolean isSalesInvoiceForDemand(Facture facture) {
        if (!isSalesInvoice(facture)) {
            return false;
        }
        return facture.getStatut() == FactureStatus.VALIDEE || facture.getStatut() == FactureStatus.PAYEE;
    }

    public boolean isPurchaseInvoiceForStock(Facture facture) {
        if (facture == null || facture.getType() != TypeFacture.ACHAT) {
            return false;
        }
        return facture.getStatut() == FactureStatus.VALIDEE || facture.getStatut() == FactureStatus.PAYEE;
    }

    public LocalDateTime resolveRevenueTimestamp(Facture facture) {
        if (facture == null) return null;
        if (facture.getDatePaiement() != null) return facture.getDatePaiement();
        if (facture.getDateCreation() != null) return facture.getDateCreation();
        if (facture.getDateEmission() != null) return facture.getDateEmission().atStartOfDay();
        return null;
    }

    public LocalDateTime resolveInvoiceTimestamp(Facture facture) {
        if (facture == null) return null;
        if (facture.getDateCreation() != null) return facture.getDateCreation();
        if (facture.getDateEmission() != null) return facture.getDateEmission().atStartOfDay();
        return null;
    }

    public LocalDate resolveInvoiceBusinessDate(Facture facture) {
        if (facture == null) return LocalDate.now();
        if (facture.getDateEmission() != null) return facture.getDateEmission();
        if (facture.getDateCreation() != null) return facture.getDateCreation().toLocalDate();
        return LocalDate.now();
    }

    public List<LigneFacture> safeLines(Facture facture) {
        if (facture == null || facture.getLignes() == null) return List.of();
        return facture.getLignes();
    }

    public BigDecimal toQuantity(LigneFacture line) {
        if (line == null || line.getQuantite() == null) return BigDecimal.ZERO;
        double quantity = line.getQuantite();
        if (Double.isNaN(quantity) || Double.isInfinite(quantity) || quantity <= 0d) return BigDecimal.ZERO;
        return BigDecimal.valueOf(quantity);
    }

    public BigDecimal sumInvoiceAmount(List<Facture> factures) {
        return factures.stream()
                .map(Facture::getMontantTTC)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumInvoiceAmountHt(List<Facture> factures) {
        return factures.stream()
                .map(Facture::getMontantHT)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public BigDecimal sumSalesRevenueForWindow(List<Facture> factures, MonthWindow monthWindow) {
        return factures.stream()
                .filter(this::isSalesInvoice)
                .filter(facture -> facture.getStatut() == FactureStatus.PAYEE)
                .filter(facture -> isInWindow(resolveRevenueTimestamp(facture), monthWindow))
                .map(Facture::getMontantTTC)
                .filter(Objects::nonNull)
                .reduce(BigDecimal.ZERO, BigDecimal::add);
    }

    public List<Facture> extractPaidSalesInvoicesForWindow(List<Facture> factures, MonthWindow monthWindow) {
        return factures.stream()
                .filter(this::isSalesInvoice)
                .filter(facture -> facture.getStatut() == FactureStatus.PAYEE)
                .filter(facture -> isInWindow(resolveRevenueTimestamp(facture), monthWindow))
                .toList();
    }

    private boolean isInWindow(LocalDateTime value, MonthWindow monthWindow) {
        return value != null && !value.isBefore(monthWindow.start()) && value.isBefore(monthWindow.end());
    }
}
