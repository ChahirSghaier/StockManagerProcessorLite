const fs = require('fs');

try {
  const content = fs.readFileSync('src/assets/i18n/fr.json', 'utf8');
  let data;
  try {
    data = JSON.parse(content);
  } catch (e) {
    console.error("JSON is currently invalid, attempting to fix by restoring a backup or manual fix.");
    process.exit(1);
  }
  
  if (data.products && data.products.detail) {
    data.products.detail.transfer_title = "Transférer";
    data.products.detail.transfer_desc = "Dépôt, magasin ou domicile.";
    data.products.detail.sale_title = "Vente";
    data.products.detail.sale_desc = "Sortie stock et paiement.";
    data.products.detail.traceability = "Traçabilité produit";
    data.products.detail.traceability_subtitle = "Achat / vente / stock";
    data.products.detail.full_history = "Historique complet";
    data.products.detail.incoming_purchases = "Entrées / achats";
    data.products.detail.outgoing_sales = "Sorties / ventes";
    data.products.detail.transfers = "Transferts";
    data.products.detail.linked_invoices = "Factures liées";
    data.products.detail.impacted_locations = "Emplacements impactés";
    data.products.detail.zones = "zone(s)";
    data.products.detail.movements = "mouvement(s)";
    data.products.detail.links = "lien(s)";
    data.products.detail.business_reading = "Lecture métier";
    data.products.detail.product_lifecycle = "Cycle de vie produit";
    data.products.detail.not_specified = "Non spécifié";
  }

  if (!data.products.pricing) {
    data.products.pricing = {
      "eyebrow": "Configurer la tarification",
      "title_fallback": "Tarification produit",
      "description": "Affichage tarification en lecture seule : prix d'achat, prix de vente, TVA et marge. Toute modification est déléguée au backend via le composant de tarification ci-dessous.",
      "catalogue": "Catalogue",
      "back_to_product": "Retour produit",
      "error_title": "Produit indisponible",
      "load_error": "Impossible de charger la tarification pour ce produit.",
      "back_to_catalogue": "Retour catalogue",
      "no_category": "Sans catégorie",
      "no_reference": "Sans référence",
      "no_barcode": "Sans code-barres",
      "stock_movement": "Mouvement stock",
      "purchase_price": "Prix d'achat",
      "supplier_base": "Base fournisseur",
      "sale_price": "Prix de vente",
      "commercial_price": "Prix commercial",
      "margin": "Taux de marge",
      "backend_reading": "Lecture backend",
      "vat": "TVA",
      "fiscal_config": "Config fiscale",
      "smp_rule": "Règle SMP Lite",
      "isolated_pricing": "Tarification isolée",
      "guide_text": "La configuration de la tarification est déléguée à un composant dédié. Cette page affiche les valeurs en lecture seule de la fiche produit.",
      "step1": "Existant",
      "step2": "Configurer",
      "step3": "Appliqué",
      "missing_id": "Identifiant produit manquant.",
      "not_found": "Produit introuvable ou accès refusé.",
      "no_vat": "Sans TVA",
      "smpRule": "Règle SMP",
      "isolatedPricing": "Prix unitaire"
    };
  }

  if (data.products.units) {
    data.products.units.stock_description = "Stock par unité {{unitLabel}}";
    data.products.units.stockDescription = "Stock par unité {{unitLabel}}";
    data.products.units.smp_rule = "Règle SMP Lite";
    data.products.units.conversion_vs_pricing = "Conversion vs tarification";
  }

  fs.writeFileSync('src/assets/i18n/fr.json', JSON.stringify(data, null, 2), 'utf8');
  console.log("fr.json fixed.");
} catch (e) {
  console.error(e);
}
