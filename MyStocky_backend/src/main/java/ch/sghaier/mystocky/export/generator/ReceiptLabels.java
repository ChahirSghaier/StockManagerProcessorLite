package ch.sghaier.mystocky.export.generator;

import ch.sghaier.mystocky.entities.facture.ModePaiement;
import ch.sghaier.mystocky.export.dto.ReceiptLanguage;

import java.util.Objects;

public record ReceiptLabels(
        ReceiptLanguage language,
        String title,
        String invoiceNumber,
        String date,
        String customer,
        String walkInCustomer,
        String product,
        String quantity,
        String unitPrice,
        String lineTotal,
        String totalHt,
        String totalTtc,
        String totalVat,
        String globalDiscount,
        String netToCollect,
        String paymentMethod,
        String amountPaid,
        String remaining,
        String thankYou,
        String notes,
        String qrValidation,
        String qrHint,
        String qrUnavailable,
        String taxBreakdown,
        String taxCode,
        String taxRate,
        String taxTreatment,
        String taxBase,
        String taxAmount,
        String lineCount,
        String taxDetailUnavailable,
        String taxableTreatment,
        String exemptTreatment,
        String zeroRatedTreatment,
        String notApplicableTreatment,
        String unknownTreatment
) {
    public static ReceiptLabels forLanguage(ReceiptLanguage language) {
        return switch (Objects.requireNonNull(language, "Receipt language is required")) {
            case FR -> new ReceiptLabels(language,
                    "RECU DE VENTE", "N° facture", "Date", "Client", "Client comptoir",
                    "Produit", "Qte", "PU TTC", "Total TTC", "Total HT", "Total TTC", "Total TVA", "Remise globale",
                    "NET A ENCAISSER", "Mode de paiement", "Montant paye", "Reste a payer",
                    "Merci de votre achat !", "Note :", "QR de verification",
                    "Scanner le QR pour verifier la reference du recu.", "QR indisponible: generation impossible.",
                    "Ventilation TVA", "Code fiscal", "Taux", "Traitement", "Base HT", "Montant TVA", "Lignes",
                    "Ventilation fiscale historique indisponible.",
                    "Taxable", "Exoneree", "Taux zero", "Non applicable", "Traitement historique non renseigne");
            case EN -> new ReceiptLabels(language,
                    "SALES RECEIPT", "Invoice no.", "Date", "Customer", "Walk-in customer",
                    "Product", "Qty", "Unit price incl. tax", "Line total incl. tax", "Total excl. tax", "Total incl. tax", "Total VAT", "Global discount",
                    "NET TO COLLECT", "Payment method", "Amount paid", "Remaining due",
                    "Thank you for your purchase!", "Note:", "QR validation",
                    "Scan the QR code to verify this receipt reference.", "QR unavailable: generation failed.",
                    "VAT breakdown", "Tax code", "Rate", "Treatment", "Tax base", "VAT amount", "Lines",
                    "Historical tax breakdown unavailable.",
                    "Taxable", "Exempt", "Zero-rated", "Not applicable", "Historical treatment not recorded");
            case AR -> new ReceiptLabels(language,
                    "إيصال بيع", "رقم الفاتورة", "التاريخ", "العميل", "عميل مباشر",
                    "المنتج", "الكمية", "سعر الوحدة شامل الضريبة", "إجمالي السطر شامل الضريبة",
                    "المجموع دون أداء", "الإجمالي شامل الضريبة", "مجموع الأداء", "الخصم العام", "الصافي المطلوب", "طريقة الدفع",
                    "المبلغ المدفوع", "المتبقي", "شكراً لشرائكم!", "ملاحظة:", "رمز التحقق QR",
                    "امسح الرمز للتحقق من مرجع الإيصال.", "تعذر إنشاء رمز QR.",
                    "تفصيل الأداء على القيمة المضافة", "الرمز الجبائي", "النسبة", "المعالجة", "الأساس دون أداء",
                    "مبلغ الأداء", "الأسطر", "التفصيل الجبائي التاريخي غير متوفر.",
                    "خاضع للأداء", "معفى", "نسبة صفر", "غير منطبق", "المعالجة التاريخية غير مسجلة");
        };
    }

    public String taxTreatment(ch.sghaier.mystocky.entities.facture.TaxTreatment treatment) {
        if (treatment == null) return unknownTreatment;
        return switch (treatment) {
            case TAXABLE -> taxableTreatment;
            case EXEMPT -> exemptTreatment;
            case ZERO_RATED -> zeroRatedTreatment;
            case NOT_APPLICABLE -> notApplicableTreatment;
        };
    }

    public String taxName(String taxCode, String backendName) {
        String localizedName = switch (taxCode == null ? "" : taxCode) {
            case "TVA_19" -> switch (language) {
                case FR -> "TVA normale 19 %";
                case EN -> "Standard VAT 19%";
                case AR -> "الأداء العادي 19٪";
            };
            case "TVA_13" -> switch (language) {
                case FR -> "TVA réduite 13 %";
                case EN -> "Reduced VAT 13%";
                case AR -> "الأداء المخفض 13٪";
            };
            case "TVA_7" -> switch (language) {
                case FR -> "TVA réduite 7 %";
                case EN -> "Reduced VAT 7%";
                case AR -> "الأداء المخفض 7٪";
            };
            case "EXO_0" -> switch (language) {
                case FR -> "Exonéré 0 %";
                case EN -> "Exempt 0%";
                case AR -> "معفى 0٪";
            };
            case "ZERO_0" -> switch (language) {
                case FR -> "Taux zéro 0 %";
                case EN -> "Zero-rated 0%";
                case AR -> "نسبة صفر 0٪";
            };
            case "NA_0" -> switch (language) {
                case FR -> "Non applicable";
                case EN -> "Not applicable";
                case AR -> "غير منطبق";
            };
            default -> null;
        };
        if (localizedName != null) return localizedName;
        if (backendName != null && !backendName.isBlank()) return backendName;
        return taxCode == null ? "" : taxCode;
    }

    public String paymentMode(ModePaiement mode) {
        if (mode == null) {
            return "";
        }
        return switch (language) {
            case FR -> switch (mode) {
                case ESPECES -> "Espèces";
                case CHEQUE -> "Chèque";
                case VIREMENT -> "Virement";
                case CARTE_BANCAIRE -> "Carte bancaire";
                case TICKET_RESTAURANT -> "Ticket restaurant";
                case TRAITE -> "Traite";
                case MOBILE_MONEY -> "Paiement mobile";
                case AUTRE -> "Autre";
            };
            case EN -> switch (mode) {
                case ESPECES -> "Cash";
                case CHEQUE -> "Cheque";
                case VIREMENT -> "Bank transfer";
                case CARTE_BANCAIRE -> "Bank card";
                case TICKET_RESTAURANT -> "Meal voucher";
                case TRAITE -> "Bill of exchange";
                case MOBILE_MONEY -> "Mobile money";
                case AUTRE -> "Other";
            };
            case AR -> switch (mode) {
                case ESPECES -> "نقداً";
                case CHEQUE -> "شيك";
                case VIREMENT -> "تحويل بنكي";
                case CARTE_BANCAIRE -> "بطاقة بنكية";
                case TICKET_RESTAURANT -> "قسيمة مطعم";
                case TRAITE -> "كمبيالة";
                case MOBILE_MONEY -> "دفع عبر الهاتف";
                case AUTRE -> "أخرى";
            };
        };
    }
}
