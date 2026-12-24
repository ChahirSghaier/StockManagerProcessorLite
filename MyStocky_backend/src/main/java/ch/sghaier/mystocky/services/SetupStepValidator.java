package ch.sghaier.mystocky.services;

import ch.sghaier.mystocky.dto.setup.SetupBusinessRequest;
import ch.sghaier.mystocky.dto.setup.SetupCompanyRequest;
import ch.sghaier.mystocky.dto.setup.SetupLocationRequest;
import ch.sghaier.mystocky.dto.setup.SetupOperationsRequest;
import ch.sghaier.mystocky.dto.setup.SetupPrinterRequest;
import org.springframework.stereotype.Component;

import java.util.Arrays;
import java.util.HashSet;
import java.util.List;
import java.util.Set;

@Component
public class SetupStepValidator {

    private static final Set<String> ALLOWED_CURRENCIES = new HashSet<>(Arrays.asList(
            "TND", "EUR", "USD", "GBP", "CHF", "CAD", "MAD", "DZD", "LYD", "EGP",
            "SAR", "AED", "QAR", "KWD", "XOF", "XAF", "NGN", "ZAR", "MRU"
    ));

    private static final Set<String> ALLOWED_PAPER_SIZES = new HashSet<>(Arrays.asList(
            "58mm", "80mm", "A4", "LETTER"
    ));

    public void validateCompany(SetupCompanyRequest request) {
        requireNonBlank(request.getCompanyName(), "companyName");
        requireMaxLength(request.getCompanyName(), 120, "companyName");
        if (request.getVatRate() != null) {
            double vat = request.getVatRate().doubleValue();
            if (vat < 0 || vat > 50) {
                throw new IllegalArgumentException("VAT rate must be between 0 and 50, got: " + vat);
            }
        }
    }

    public void validateAdmin(String username, String password) {
        requireNonBlank(username, "username");
        requireMinLength(username, 3, "username");
        requireNonBlank(password, "password");
        requireMinLength(password, 6, "password");
    }

    public void validateLocation(SetupLocationRequest request) {
        if (request.getLocationType() != null) {
            // Accept both legacy UI labels and canonical enum names
            List<String> accepted = Arrays.asList(
                "STORE", "AISLE", "SHELF", "RESERVE", "HOME", "VEHICLE", "WAREHOUSE", "CUSTOM",
                "MAGASIN", "RAYON", "DOMICILE", "DEPOT", "SAV", "TRANSIT" // legacy aliases
            );
            requireInList(request.getLocationType(), accepted, "locationType");
        }
    }

    public void validateBusiness(SetupBusinessRequest request) {
        requireNonBlank(request.getCurrency(), "currency");
        if (!ALLOWED_CURRENCIES.contains(request.getCurrency())) {
            throw new IllegalArgumentException("Unsupported currency: " + request.getCurrency()
                    + ". Allowed: " + String.join(", ", ALLOWED_CURRENCIES));
        }
        if (request.getDefaultTaxRate() != null) {
            double tax = request.getDefaultTaxRate();
            if (tax < 0 || tax > 0.50) {
                throw new IllegalArgumentException("Default tax rate must be between 0 and 0.50, got: " + tax);
            }
        }
        if (request.getInvoiceNumberingSeed() != null) {
            requireMaxLength(request.getInvoiceNumberingSeed(), 30, "invoiceNumberingSeed");
        }
    }

    public void validateOperations(SetupOperationsRequest request) {
        if (request.getInvoiceReminderDelayDays() != null) {
            if (request.getInvoiceReminderDelayDays() < 1 || request.getInvoiceReminderDelayDays() > 90) {
                throw new IllegalArgumentException("Reminder delay must be between 1 and 90 days");
            }
        }
        if (request.getPaymentGracePeriodDays() != null) {
            if (request.getPaymentGracePeriodDays() < 0 || request.getPaymentGracePeriodDays() > 90) {
                throw new IllegalArgumentException("Grace period must be between 0 and 90 days");
            }
        }
        if (request.getStockAlertThreshold() != null) {
            if (request.getStockAlertThreshold() < 0 || request.getStockAlertThreshold() > 99999) {
                throw new IllegalArgumentException("Stock alert threshold must be between 0 and 99999");
            }
        }
    }

    public void validatePrinter(SetupPrinterRequest request) {
        if (request.getPaperSize() != null && !ALLOWED_PAPER_SIZES.contains(request.getPaperSize())) {
            throw new IllegalArgumentException("Unsupported paper size: " + request.getPaperSize()
                    + ". Allowed: " + String.join(", ", ALLOWED_PAPER_SIZES));
        }
    }

    private void requireNonBlank(String value, String field) {
        if (value == null || value.trim().isEmpty()) {
            throw new IllegalArgumentException(field + " is required");
        }
    }

    private void requireMinLength(String value, int min, String field) {
        if (value != null && value.length() < min) {
            throw new IllegalArgumentException(field + " must be at least " + min + " characters");
        }
    }

    private void requireMaxLength(String value, int max, String field) {
        if (value != null && value.length() > max) {
            throw new IllegalArgumentException(field + " must not exceed " + max + " characters");
        }
    }

    private void requireInList(String value, java.util.List<String> allowed, String field) {
        if (!allowed.contains(value)) {
            throw new IllegalArgumentException(field + " must be one of: " + String.join(", ", allowed));
        }
    }
}
