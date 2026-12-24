# ADR-006 — Keyboard First POS

**Statut :** ACCEPTÉE
**Date :** Juillet 2026
**Moteur :** La caisse est avant tout un outil de productivité physique, pas un formulaire administratif.

## Contexte

L'audit RC1.2 a confirmé que les utilisateurs de SMP Lite passent la majorité de leur temps à saisir des lignes de facture. L'usage simultané d'un clavier physique, d'un scanner USB, et ponctuellement de la souris, doit être fluide et prévisible. Les comportements par défaut du navigateur ne garantissent pas cette prévisibilité.

## Décision

Le clavier est le mode de saisie prioritaire pour toutes les opérations critiques de caisse. La souris est optionnelle.

## Règles

1. **Toutes les opérations critiques de caisse doivent être réalisables sans souris.**
   - Recherche produit
   - Ajout de ligne
   - Modification de quantité / prix
   - Changement de mode de paiement
   - Validation de paiement
   - Création d'une nouvelle vente

2. **Le scanner est traité comme une source de saisie prioritaire.**
   - Le scanner USB (keyboard wedge) est supporté au même titre que la saisie clavier
   - Aucune condition Electron n'est requise pour le fonctionnement du scanner
   - Les suffixes CR/LF/CR+LF sont normalisés automatiquement
   - Une chaîne reçue rapidement caractère par caractère est détectée comme scan et déclenche une recherche immédiate (sans debounce)

3. **Le focus est géré explicitement et ne dépend jamais du comportement par défaut du navigateur.**
   - Après chaque action d'ajout d'article, le focus retourne automatiquement sur le champ de recherche
   - Le focus n'est jamais perdu à cause d'un re-rendu Angular
   - Les suggestions ne capturent pas le focus par défaut

4. **Le parcours d'ajout d'une ligne est une séquence déterministe :**
   ```text
   Recherche → Saisie/Scan → Entrée → Ajout → Focus recherche
   ```
   Aucune interaction ne nécessite la souris dans ce cycle.

5. **Les écrans tactiles sont supportés mais ne dégradent pas l'expérience clavier.**
   - Les boutons tactiles sont accessibles au clavier (tabindex)
   - Les zones cliquables sont suffisamment grandes (min 44px)
   - Les gestes tactiles ne remplacent jamais les actions clavier

## Justification

- Un caissier professionnel saisit 20+ lignes par facture
- Chaque passage souris coûte 0.5 à 1 seconde
- Le scanner USB est le périphérique le plus courant en caisse
- Le comportement de focus par défaut du navigateur est inadapté aux flux de caisse
- Les re-rendus Angular peuvent perdre le focus sans gestion explicite

## Conséquences

- `ProductBusinessSearchComponent` doit être adapté pour le support scanner universel
- `InvoiceKeyboardShortcutsService` doit être étendu (raccourcis ligne)
- Le cycle focus recherche → ajout → focus recherche doit être garanti par la page
- Les tests doivent vérifier le flux clavier, pas seulement le flux souris
- Les régressions de focus sont bloquantes (P0)
