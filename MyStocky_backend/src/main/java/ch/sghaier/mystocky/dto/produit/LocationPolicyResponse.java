package ch.sghaier.mystocky.dto.produit;

import java.util.List;

/**
 * Image exposable de la policy de composition (LocationHierarchyPolicy) :
 * le client orchestre ses formulaires sans dupliquer les règles.
 *
 * kindRules : pour chaque kind de parent, la liste des kinds d'enfants autorisés.
 * parentTypes : restriction de type du parent (vide = non restreint) — ex. ROOT ne
 * peut avoir d'enfants que si son type est STORE (Magasin), jamais HOME (Domicile).
 */
public record LocationPolicyResponse(
        List<String> creatableKinds,
        List<ParentKindRule> kindRules) {

    public record ParentKindRule(
            String parentKind,
            List<String> parentTypes,
            List<String> childKinds) {
    }
}
