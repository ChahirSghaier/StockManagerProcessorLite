# S20.4-C — Final Runtime Validation

## Verdict

# PARTIAL — non clôturé

Le code S20.4-B reste figé. Aucun fichier source n’a été modifié pendant S20.4-C. La clôture `CLOSED` n’est pas justifiée, car les preuves BUILD, TEST et RUNTIME complètes n’ont pas pu être obtenues dans l’environnement disponible.

## Matrice de preuve

| Gate | Résultat | Preuve |
|---|---|---|
| Code | PASS | Le patch `trackByLineId` et les éléments existants (`activeLineId`, `active-line`, `aria-current`, `lockedUnit`) ont été relus. |
| Frontend build | NON PROUVÉ | Le dépôt Windows/FUSE bloque les processus Angular/TypeScript ; le build précédent s’est terminé avec le code 137 sans diagnostic. La copie native n’a pas pu être reconstruite avant expiration/blocage du montage. |
| Backend build | NON EXÉCUTABLE | Java 21 est disponible, mais Maven n’est pas installé (`mvn: command not found`). |
| Tests backend | NON EXÉCUTÉS | Aucun lancement Maven possible dans cet environnement. Les artefacts existants ne remplacent pas une exécution de la suite complète. |
| Tests frontend | NON EXÉCUTÉS | Aucun résultat fiable obtenu avant blocage de l’environnement frontend. |
| Backend runtime | NON PROUVÉ | L’artefact JAR existant a été lancé en smoke test, mais le port 8080 n’a pas répondu pendant la fenêtre de vérification. Le scénario vente/paiement n’a donc pas été exécuté. |
| Vente/paiement/EXIT | NON VÉRIFIÉ | Impossible de prouver `EXIT → STORAGE_AREA actif` et l’absence de `EXIT = ROOT`. |
| UX runtime | NON VÉRIFIÉE | La route de vente n’a pas pu être montée avec les données représentatives. |
| Responsive/navbar | NON VÉRIFIÉ | Les largeurs 1440, 1280, 1024, 820 et 390 px, navbar ouverte/réduite, n’ont pas été rejouées. |

## Contrôle de périmètre

S20.4-C a respecté la contrainte de validation seule :

- aucune nouvelle modification de code ;
- aucune refonte UX ;
- aucun changement backend, métier ou DTO ;
- aucun nouveau correctif appliqué sur la localisation, les unités, le paiement ou le responsive.

## Cause bloquante

Deux limitations distinctes empêchent la preuve complète :

1. Le dépôt frontend est monté via Windows/FUSE et les opérations de copie, build et scan récursif restent bloquées ou trop lentes.
2. Maven n’est pas installé dans le sandbox ; l’artefact backend existant ne permet pas de certifier un build ni la suite de tests complète.

## Prochaine action requise hors sandbox bloqué

Depuis un environnement Linux natif ou la machine locale avec Node/npm, Java et Maven disponibles :

1. exécuter le build frontend Angular ;
2. exécuter le build et la suite backend Maven ;
3. lancer le runtime frontend/backend ;
4. jouer le scénario vente → emplacement → paiement → `EXIT` ;
5. vérifier `EXIT` comme `STORAGE_AREA` actif et non `ROOT` ;
6. rejouer les scénarios UX et la matrice responsive/navbar ;
7. compléter le verdict uniquement si `BUILD + TEST + RUNTIME` sont tous prouvés.

## Conclusion

**S20.4-C = PARTIAL.** Le patch structurel S20.4-B est conservé et aucun code supplémentaire n’a été introduit. La release ne peut pas être déclarée validée depuis cet environnement.
