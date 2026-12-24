# Rapport d’exécution — S20.4-B

## Résultat exécutif

S20.4-B a été traité comme un correctif minimal piloté par preuves. Une seule modification fonctionnelle a été retenue : la grille des lignes de vente n’utilise plus l’index du tableau comme identité Angular de ligne. Elle utilise désormais `lineId`, déjà généré et conservé par la façade, avec repli sur l’identité objet uniquement pour les drafts legacy dépourvus d’identifiant.

Aucune modification backend, DTO, calcul de prix, stock, TVA, localisation, conversion, route `sale/:invoiceId` ou logique métier n’a été introduite.

## Gates et décisions

| Sujet | Preuve disponible | Décision |
|---|---|---|
| Icône de localisation | Le template du sélecteur contient une seule icône persistante `.ls-pill-icon` dans le pill fermé. Les icônes `.ls-tier-icon` sont confinées aux options du dropdown. | Aucun patch cosmétique ; aucune suppression d’icône. |
| Verrou d’unité | `unitSelectorDisabled()` dépend de `productContext.unitRules.lockedUnit`; le `<select>` est désactivé et relié par `aria-describedby` à l’aide traduite `invoices.sale_page.unit_locked_hint`. | Conservation de l’implémentation existante ; aucun déplacement de logique. |
| Ligne active | `activeLineId` est déjà porté par la page et transmis à la grille, la row et la ligne métier ; `active-line` et `aria-current` existent déjà. | Conservation ; aucun second état indexé ajouté. |
| Identité des rows | La façade génère des `lineId` à l’ajout produit, à la liaison, pour les lignes libres/services et lors de la normalisation. La grille utilisait pourtant encore `trackByIndex`. | Correction minimale : `trackByLineId`. |
| Responsive | Aucun runtime fiable n’a pu être monté depuis le dépôt sur le filesystem Windows monté ; aucune collision navbar/viewport n’est donc démontrée. | Aucun patch responsive spéculatif. |

## Modification retenue

Fichier modifié : `MyStocky/src/app/shared/ui/invoice-lines/invoice-line-grid/invoice-line-grid.component.ts`.

Le `*ngFor` des lignes utilise maintenant `trackBy: trackByLineId`. Cette fonction renvoie `line.lineId` lorsque celui-ci existe et l’objet lui-même en repli legacy. Les index restent utilisés uniquement comme coordonnées d’événements vers les services existants ; ils ne servent plus d’identité de rendu, de focus ou de sélection.

## Validation

### Validation statique effectuée

La structure finale a été relue directement après modification. Elle confirme :

- la présence de `trackBy: trackByLineId` dans la grille ;
- la présence de `activeLineId` dans la chaîne page → grille → row → ligne ;
- la conservation de l’aide `lockedUnit` et de `aria-describedby` ;
- une seule icône persistante dans le pill fermé du sélecteur de localisation ;
- l’absence de modification des services métier et des contrats backend dans ce correctif.

### Build et TypeScript

Le build Angular et le type-check ont été tentés dans une copie Linux avec les dépendances locales, mais le processus sur le dépôt monté Windows est resté silencieux puis a été terminé avec le code 137. Aucun diagnostic compilateur n’a été produit. Ce résultat est une **limitation d’environnement**, pas une réussite de build ; il doit être rejoué depuis l’environnement de développement local ou une copie Linux native du dépôt.

Les scans récursifs Git/find sur le montage FUSE ont également été évités après blocage prolongé. Aucun résultat de test automatisé ne doit donc être présenté comme exécuté dans cette passe.

## Runtime et matrice responsive

La preuve runtime demandée par S20.4-A n’a pas pu être complétée dans cette passe : l’environnement disponible n’a pas permis de maintenir le serveur Angular et d’exécuter la route interactive avec les fixtures produit verrouillées. Par conséquent, les largeurs 1440, 1280, 1024, 820 et 390 px, ainsi que les états navbar ouverte/réduite, restent explicitement **non vérifiés**.

## Régressions et périmètre

Le correctif est limité à l’identité de rendu des rows. Il ne change ni les index transmis aux callbacks, ni les mutations de façade, ni les règles d’unité, ni les calculs. Le risque résiduel principal est l’absence de validation compilée/runtime dans le montage Windows ; cette validation doit être la prochaine étape avant release.

## Conclusion

Le gate S20.4-B est **partiellement satisfait** : l’anomalie structurelle démontrée dans le code — `trackByIndex` malgré l’existence de `lineId` — est corrigée minimalement. Les gates DOM/runtime et responsive ne sont pas déclarés passants faute d’exécution fiable. Aucun élargissement UX ou patch fondé sur hypothèse n’a été appliqué.
