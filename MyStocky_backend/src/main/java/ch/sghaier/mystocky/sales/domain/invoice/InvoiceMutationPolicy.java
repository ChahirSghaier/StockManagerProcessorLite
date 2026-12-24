package ch.sghaier.mystocky.sales.domain.invoice;

import ch.sghaier.mystocky.entities.facture.Facture;
import ch.sghaier.mystocky.entities.facture.FactureParty;
import ch.sghaier.mystocky.entities.facture.FactureStatus;
import ch.sghaier.mystocky.entities.facture.LigneFacture;
import ch.sghaier.mystocky.exception.ConflictException;
import ch.sghaier.mystocky.services.facture.TypeFacture;
import java.time.LocalDate;
import java.util.List;
import java.util.regex.Pattern;

public final class InvoiceMutationPolicy {
    private static final Pattern TAX_ID = Pattern.compile("^[A-Z0-9][A-Z0-9./-]{2,31}$");

    private InvoiceMutationPolicy() {}

    public static void validateDraft(Facture draft) {
        if (draft == null) throw new IllegalArgumentException("Requete facture obligatoire");
        if (draft.getType() == TypeFacture.PAIEMENT) {
            throw new IllegalArgumentException("Type facture invalide");
        }
        if (TypeFacture.ACHAT.equals(draft.getType()) && !hasText(draft.getFournisseurId())) {
            throw new IllegalArgumentException("Fournisseur obligatoire pour une facture achat");
        }
        if (draft.getDateEmission() != null && draft.getDateEmission().isAfter(LocalDate.now())) {
            throw new IllegalArgumentException("La date d'emission ne peut pas etre dans le futur");
        }
        normalizeParty(draft.getVendeur(), "vendeur");
        normalizeParty(draft.getAcheteur(), "acheteur");
        validateLines(draft.getType(), draft.getLignes());
    }

    public static void assertEditable(Facture invoice) {
        if (FactureStatus.ANNULEE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture annulee");
        }
        if (FactureStatus.VALIDEE.equals(invoice.getStatut())) {
            throw new ConflictException("Facture deja validee");
        }
        if (FactureStatus.PAYEE.equals(invoice.getStatut())
                || FactureStatus.PARTIELLEMENT_PAYEE.equals(invoice.getStatut())
                || invoice.hasPaiements()) {
            throw new ConflictException("Facture deja payee");
        }
    }

    public static void validateLineForType(TypeFacture type, LigneFacture line) {
        if (!TypeFacture.VENTE.equals(type)) return;
        validateSaleLine(line, 1);
    }

    private static void validateLines(TypeFacture type, List<LigneFacture> lines) {
        if (TypeFacture.VENTE.equals(type)) {
            if (lines == null || lines.isEmpty()) throw new IllegalArgumentException("La facture exige au moins une ligne");
            for (int i = 0; i < lines.size(); i++) validateSaleLine(lines.get(i), i + 1);
        } else if (TypeFacture.ACHAT.equals(type) && lines != null) {
            for (int i = 0; i < lines.size(); i++) {
                LigneFacture line = lines.get(i);
                if (line != null && hasText(line.getProduitId()) && !hasText(line.getUnite())) {
                    throw new IllegalArgumentException("Unite obligatoire pour la ligne " + (i + 1) + " d'une facture d'achat liee au stock");
                }
            }
        }
    }

    private static void validateSaleLine(LigneFacture line, int number) {
        if (line == null) throw new IllegalArgumentException("Produit obligatoire pour la ligne " + number);
        boolean service = hasText(line.getServiceId());
        if (service) {
            if (line.getQuantite() == null || line.getQuantite() <= 0d) {
                throw new IllegalArgumentException("Quantite invalide pour la ligne " + number);
            }
            if (!hasText(line.getNomProduit())) throw new IllegalArgumentException("Service line " + number + " requires a name");
            return;
        }
        if (!hasText(line.getProduitId())) throw new IllegalArgumentException("Produit obligatoire pour la ligne " + number);
        if (!hasText(line.getUnite())) throw new IllegalArgumentException("Unite obligatoire pour la ligne " + number);
        if (line.getQuantite() == null || line.getQuantite() <= 0d) {
            throw new IllegalArgumentException("Quantite invalide pour la ligne " + number);
        }
    }

    private static void normalizeParty(FactureParty party, String label) {
        if (party == null) return;
        party.setNom(trimToNull(party.getNom()));
        party.setAdresse(trimToNull(party.getAdresse()));
        party.setMatriculeFiscal(trimToNull(party.getMatriculeFiscal()));
        if (party.getCustomerId() != null) {
            if (!hasText(party.getMatriculeFiscal())) return;
            if (!hasText(party.getNom())) {
                throw new IllegalArgumentException("Nom " + label + " obligatoire si identite fiscale renseignee");
            }
            validateTaxId(party, label);
            return;
        }
        boolean hasAny = hasText(party.getNom()) || hasText(party.getAdresse()) || hasText(party.getMatriculeFiscal());
        if (!hasAny) return;
        if (!hasText(party.getNom())) throw new IllegalArgumentException("Nom " + label + " obligatoire si identite fiscale renseignee");
        if (!hasText(party.getMatriculeFiscal())) throw new IllegalArgumentException("Matricule fiscal " + label + " obligatoire si identite fiscale renseignee");
        validateTaxId(party, label);
    }

    private static void validateTaxId(FactureParty party, String label) {
        String normalized = party.getMatriculeFiscal().toUpperCase();
        if (!TAX_ID.matcher(normalized).matches()) throw new IllegalArgumentException("Matricule fiscal " + label + " invalide");
        party.setMatriculeFiscal(normalized);
    }

    private static String trimToNull(String value) {
        if (value == null) return null;
        String trimmed = value.trim();
        return trimmed.isEmpty() ? null : trimmed;
    }

    private static boolean hasText(String value) {
        return value != null && !value.isBlank();
    }
}
