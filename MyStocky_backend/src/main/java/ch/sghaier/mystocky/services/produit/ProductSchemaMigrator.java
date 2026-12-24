package ch.sghaier.mystocky.services.produit;

import java.util.Map;

/**
 * Interface conceptuelle pour la migration du contrat JSON des attributs produit.
 * Actuellement vide (aucune migration active), prête pour la future V2.
 */
public interface ProductSchemaMigrator {
    Map<String, Object> migrate(Map<String, Object> input);
}
