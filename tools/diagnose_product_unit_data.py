#!/usr/bin/env python3
"""Read-only inventory of product unit representations in a SQLite database."""

from __future__ import annotations

import argparse
import hashlib
import json
import sqlite3
import sys
from collections import Counter, defaultdict
from datetime import datetime, timezone
from decimal import Decimal, InvalidOperation
from pathlib import Path
from urllib.parse import quote


ALIASES = {
    "u": "piece", "unite": "piece", "unité": "piece", "unit": "piece",
    "pcs": "piece", "pc": "piece", "pièce": "piece", "pièces": "piece",
    "pieces": "piece", "litre": "l", "litres": "l", "kilogramme": "kg",
    "kilogrammes": "kg", "kilo": "kg", "kilos": "kg", "cartons": "carton",
    "palettes": "palette", "paquet": "packet",
}
FAMILY_TIER = {
    "palette": ("count", 40), "carton": ("count", 30),
    "packet": ("count", 20), "pack": ("count", 20), "piece": ("count", 10),
    "kg": ("weight", 40), "g": ("weight", 30), "mg": ("weight", 20),
    "l": ("volume", 40), "ml": ("volume", 30),
}
REQUIRED_COLUMNS = {
    "products": {"id", "base_unit", "unit_system", "attributs"},
    "stock_balances": {"product_id", "base_unit", "current_quantity", "reserved_quantity"},
    "stock_movements": {
        "product_id", "unite", "quantite", "unite_saisie", "quantite_saisie",
        "quantite_convertie",
    },
    "product_units": {"product_id", "unit_name", "unit_type", "sort_order"},
    "unit_conversion_rules": {"product_id", "from_unit", "to_unit", "factor"},
}


def normalize_unit(value: object) -> str:
    if value is None:
        return ""
    normalized = str(value).strip().casefold()
    return ALIASES.get(normalized, normalized)


def sha256(path: Path) -> str:
    digest = hashlib.sha256()
    with path.open("rb") as source:
        for chunk in iter(lambda: source.read(1024 * 1024), b""):
            digest.update(chunk)
    return digest.hexdigest()


def open_read_only(path: Path) -> sqlite3.Connection:
    uri = f"file:{quote(path.as_posix(), safe='/:')}?mode=ro"
    connection = sqlite3.connect(uri, uri=True)
    connection.row_factory = sqlite3.Row
    connection.execute("PRAGMA query_only=ON")
    if connection.execute("PRAGMA query_only").fetchone()[0] != 1:
        connection.close()
        raise RuntimeError("SQLite query_only could not be enabled")
    actual = Path(connection.execute("PRAGMA database_list").fetchone()["file"]).resolve()
    if actual != path:
        connection.close()
        raise RuntimeError(f"Opened database path mismatch: {actual} != {path}")
    return connection


def verify_schema(connection: sqlite3.Connection) -> None:
    for table, expected in REQUIRED_COLUMNS.items():
        exists = connection.execute(
            "SELECT 1 FROM sqlite_master WHERE type='table' AND name=?", (table,)
        ).fetchone()
        if exists is None:
            raise RuntimeError(f"Required table is absent: {table}")
        columns = {
            row["name"] for row in connection.execute(f'PRAGMA table_info("{table}")')
        }
        missing = expected - columns
        if missing:
            raise RuntimeError(f"{table} is missing required columns: {sorted(missing)}")


def parse_unit_system(raw_attributes: object) -> tuple[str, str, list[dict], list[str]]:
    if raw_attributes is None or not str(raw_attributes).strip():
        return "ABSENT", "", [], []
    try:
        attributes = json.loads(str(raw_attributes))
    except (TypeError, json.JSONDecodeError):
        return "INVALID_JSON", "", [], ["attributs JSON invalide"]
    if not isinstance(attributes, dict):
        return "INVALID_JSON_ROOT", "", [], ["attributs ne contient pas un objet JSON"]
    if "unitSystem" not in attributes:
        return "ABSENT", "", [], []
    system = attributes["unitSystem"]
    if not isinstance(system, dict):
        return "INVALID_UNIT_SYSTEM", "", [], ["unitSystem n'est pas un objet"]
    base = normalize_unit(system.get("baseUnit"))
    if not base:
        return "INVALID_UNIT_SYSTEM", "", [], ["baseUnit absente ou vide"]
    raw_rules = system.get("rules", [])
    if not isinstance(raw_rules, list):
        return "INVALID_UNIT_SYSTEM", base, [], ["rules n'est pas une liste"]

    rules: list[dict] = []
    issues: list[str] = []
    for index, item in enumerate(raw_rules):
        if not isinstance(item, dict):
            issues.append(f"règle {index}: structure invalide")
            continue
        parent = normalize_unit(item.get("fromUnit"))
        child = normalize_unit(item.get("toUnit"))
        try:
            factor = Decimal(str(item.get("factor")))
        except (InvalidOperation, TypeError, ValueError):
            factor = None
        if not parent or not child or factor is None or not factor.is_finite():
            issues.append(f"règle {index}: unité ou facteur absent/invalide")
            continue
        rules.append({"parent": parent, "child": child, "factor": factor})
        if parent == child:
            issues.append(f"règle {index}: unité parente identique à l'enfant")
        if factor <= 0 or factor != factor.to_integral_value():
            issues.append(f"règle {index}: facteur non entier strictement positif")
        parent_family = FAMILY_TIER.get(parent)
        child_family = FAMILY_TIER.get(child)
        if parent_family and child_family:
            if parent_family[0] != child_family[0]:
                issues.append(f"règle {index}: familles d'unités incompatibles")
            elif parent_family[1] <= child_family[1]:
                issues.append(f"règle {index}: direction parent-enfant incompatible")

    duplicate_edges = Counter((rule["parent"], rule["child"]) for rule in rules)
    if any(count > 1 for count in duplicate_edges.values()):
        issues.append("relations en double")

    graph: dict[str, list[tuple[str, Decimal]]] = defaultdict(list)
    for rule in rules:
        graph[rule["parent"]].append((rule["child"], rule["factor"]))
    state: dict[str, int] = {}

    def has_cycle(unit: str) -> bool:
        if state.get(unit) == 1:
            return True
        if state.get(unit) == 2:
            return False
        state[unit] = 1
        for child, _ in graph.get(unit, []):
            if has_cycle(child):
                return True
        state[unit] = 2
        return False

    if any(has_cycle(unit) for unit in graph):
        issues.append("cycle de conversion")

    reachable = {base}
    changed = True
    while changed:
        changed = False
        for rule in rules:
            if rule["child"] in reachable and rule["parent"] not in reachable:
                reachable.add(rule["parent"])
                changed = True
    disconnected = sorted(
        {unit for rule in rules for unit in (rule["parent"], rule["child"])} - reachable
    )
    if disconnected:
        issues.append("unités sans chemin vers base: " + ", ".join(disconnected))

    factor_to_base: dict[str, Decimal] = {base: Decimal(1)}
    changed = True
    while changed:
        changed = False
        for rule in rules:
            parent = rule["parent"]
            child = rule["child"]
            factor = rule["factor"]
            if factor <= 0:
                continue
            if child in factor_to_base:
                candidate = factor_to_base[child] * factor
                if parent not in factor_to_base:
                    factor_to_base[parent] = candidate
                    changed = True
                elif factor_to_base[parent] != candidate:
                    issues.append("chemins composés produisent des facteurs contradictoires")
            if parent in factor_to_base:
                candidate = factor_to_base[parent] / factor
                if child not in factor_to_base:
                    factor_to_base[child] = candidate
                    changed = True
                elif factor_to_base[child] != candidate:
                    issues.append("chemins composés produisent des facteurs contradictoires")

    return ("INVALID_RULES" if issues else "VALID", base, rules, issues)


def grouped_rows(connection: sqlite3.Connection, sql: str) -> dict[str, list[sqlite3.Row]]:
    grouped: dict[str, list[sqlite3.Row]] = defaultdict(list)
    for row in connection.execute(sql):
        grouped[str(row["product_id"])].append(row)
    return grouped


def fmt_units(values: list[str]) -> str:
    return ", ".join(f"`{value}`" for value in sorted(set(values))) if values else "—"


def fmt_rules(rules: list[dict]) -> str:
    if not rules:
        return "—"
    return "; ".join(
        f"`{rule['parent']} → {rule['child']} × {rule['factor']}`"
        for rule in rules
    )


def inventory(connection: sqlite3.Connection) -> tuple[list[dict], Counter, Counter]:
    products = connection.execute(
        "SELECT id, base_unit, unit_system, attributs FROM products ORDER BY id"
    ).fetchall()
    balances = grouped_rows(
        connection,
        "SELECT product_id, base_unit FROM stock_balances ORDER BY product_id, id",
    )
    movements = grouped_rows(
        connection,
        "SELECT product_id, unite, unite_saisie, quantite_saisie, quantite_convertie "
        "FROM stock_movements ORDER BY product_id, timestamp, id",
    )
    product_units = grouped_rows(
        connection,
        "SELECT product_id, unit_name, unit_type, sort_order "
        "FROM product_units ORDER BY product_id, sort_order, id",
    )
    legacy_rules = grouped_rows(
        connection,
        "SELECT product_id, from_unit, to_unit, factor "
        "FROM unit_conversion_rules ORDER BY product_id, from_unit, to_unit, id",
    )

    report: list[dict] = []
    categories: Counter = Counter()
    flags: Counter = Counter()
    for product in products:
        product_id = str(product["id"])
        attr_status, attr_base, rules, attr_issues = parse_unit_system(product["attributs"])
        product_base = normalize_unit(product["base_unit"])
        legacy_base = normalize_unit(product["unit_system"])
        product_balances = balances.get(product_id, [])
        balance_units = [normalize_unit(row["base_unit"]) for row in product_balances]
        product_movements = movements.get(product_id, [])
        movement_units = [
            normalize_unit(row["unite"]) for row in product_movements if row["unite"]
        ]
        entered_units = [
            normalize_unit(row["unite_saisie"])
            for row in product_movements if row["unite_saisie"]
        ]
        units = product_units.get(product_id, [])
        unit_names = [normalize_unit(row["unit_name"]) for row in units if row["unit_name"]]
        old_rules = legacy_rules.get(product_id, [])
        old_rule_signatures = {
            (
                normalize_unit(row["from_unit"]),
                normalize_unit(row["to_unit"]),
                Decimal(str(row["factor"])) if row["factor"] is not None else None,
            )
            for row in old_rules
        }
        active_signatures = {
            (rule["parent"], rule["child"], rule["factor"]) for rule in rules
        }
        connected_units = {attr_base} if attr_base else set()
        changed = True
        while changed:
            changed = False
            for rule in rules:
                if rule["child"] in connected_units and rule["parent"] not in connected_units:
                    connected_units.add(rule["parent"])
                    changed = True
        reasons: list[str] = []
        if attr_status.startswith("INVALID"):
            reasons.extend(attr_issues)
        if attr_status == "INVALID_RULES":
            reasons.extend(attr_issues)
        if attr_base and product_base and attr_base != product_base:
            reasons.append("products.base_unit diverge de attributs.unitSystem.baseUnit")
        if product_base and legacy_base and product_base != legacy_base:
            reasons.append("products.unit_system diverge de products.base_unit (sens legacy à confirmer)")
        if attr_base and legacy_base and attr_base != legacy_base:
            reasons.append("products.unit_system diverge de la base JSON")
        if attr_base and any(unit and unit != attr_base for unit in balance_units):
            reasons.append("au moins un stock_balance déclare une autre unité")
        if old_rules and old_rule_signatures != active_signatures:
            reasons.append("unit_conversion_rules diverge des règles JSON (autorité inconnue)")
        invalid_legacy_rules = []
        for row in old_rules:
            try:
                legacy_factor = Decimal(str(row["factor"]))
                if (
                    row["factor"] is None or not legacy_factor.is_finite()
                    or legacy_factor <= 0
                    or legacy_factor != legacy_factor.to_integral_value()
                ):
                    invalid_legacy_rules.append(row)
            except (InvalidOperation, TypeError, ValueError):
                invalid_legacy_rules.append(row)
        if invalid_legacy_rules:
            reasons.append("unit_conversion_rules contient des facteurs absents, non positifs ou non entiers")
        if units and attr_base and attr_base not in set(unit_names):
            reasons.append("product_units ne contient pas l'unité de base JSON")
        unlinked_units = sorted(
            {
                unit for unit in unit_names + movement_units + entered_units
                if unit and unit not in connected_units
            }
        ) if attr_base else []
        if unlinked_units:
            reasons.append("unités déclarées/utilisées sans chemin JSON vers la base: " + ", ".join(unlinked_units))

        has_unparsed = attr_status.startswith("INVALID")
        has_conflict = any(
            reason.startswith("products.base_unit")
            or reason.startswith("products.unit_system")
            or reason.startswith("au moins un stock_balance")
            or reason.startswith("unit_conversion_rules")
            for reason in reasons
        )
        if has_unparsed:
            category = "non analysable"
        elif has_conflict:
            category = "contradictoire"
        elif attr_status == "ABSENT":
            category = "historique incomplet"
            reasons.append("attributs.unitSystem absent; hiérarchie non démontrée")
        elif units and attr_base and attr_base not in set(unit_names):
            category = "historique incomplet"
        else:
            category = "cohérent"
        if attr_status == "INVALID_RULES":
            category = "non analysable"

        movement_missing_entered_qty = sum(
            row["quantite_saisie"] is None for row in product_movements
        )
        movement_missing_converted_qty = sum(
            row["quantite_convertie"] is None for row in product_movements
        )
        incomplete_movement_snapshot = any(
            not row["unite_saisie"]
            or row["quantite_saisie"] is None
            or (
                normalize_unit(row["unite_saisie"]) != attr_base
                and row["quantite_convertie"] is None
            )
            for row in product_movements
        )
        if incomplete_movement_snapshot:
            reasons.append("mouvements sans snapshot complet unité/quantité saisie ou quantité convertie")
        if not rules and (
            any(unit_names and unit != attr_base for unit in unit_names)
            or any(unit != attr_base for unit in movement_units + entered_units if unit)
        ):
            reasons.append("unités secondaires observées sans règle JSON correspondante")
            if category == "cohérent":
                category = "historique incomplet"
        if incomplete_movement_snapshot and category == "cohérent":
            category = "historique incomplet"

        result = {
            "id": product_id,
            "category": category,
            "reason": "; ".join(dict.fromkeys(reasons)) or "aucune divergence détectée",
            "attribute_status": attr_status,
            "attribute_base": attr_base or "—",
            "product_base": product["base_unit"] or "—",
            "legacy_base": product["unit_system"] or "—",
            "rules": fmt_rules(rules),
            "balance_count": len(product_balances),
            "balance_units": fmt_units(balance_units),
            "movement_count": len(product_movements),
            "movement_units": fmt_units(movement_units),
            "entered_units": fmt_units(entered_units),
            "entered_qty_present": len(product_movements) - movement_missing_entered_qty,
            "entered_qty_missing": movement_missing_entered_qty,
            "converted_qty_present": len(product_movements) - movement_missing_converted_qty,
            "converted_qty_missing": movement_missing_converted_qty,
            "product_unit_count": len(units),
            "product_units": fmt_units(unit_names),
            "legacy_rule_count": len(old_rules),
            "legacy_rules": "; ".join(
                f"`{normalize_unit(row['from_unit'])} → {normalize_unit(row['to_unit'])} "
                f"× {row['factor'] if row['factor'] is not None else 'NULL'}`"
                for row in old_rules
            ) or "—",
            "attribute_issues": "; ".join(attr_issues) or "—",
        }
        report.append(result)
        categories[category] += 1
        for reason in dict.fromkeys(reasons):
            flags[reason] += 1
    return report, categories, flags


def render_report(
    path: Path,
    before_hash: str,
    products: list[dict],
    categories: Counter,
    flags: Counter,
) -> str:
    balance_total = sum(row["balance_count"] for row in products)
    movement_total = sum(row["movement_count"] for row in products)
    product_unit_total = sum(row["product_unit_count"] for row in products)
    legacy_rule_total = sum(row["legacy_rule_count"] for row in products)
    now = datetime.now(timezone.utc).isoformat(timespec="seconds")
    lines = [
        "# S18.4 — Inventaire des divergences d’unités (lecture seule)",
        "",
        f"- **Généré (UTC) :** `{now}`",
        f"- **Base explicitement auditée :** `{path}`",
        f"- **SHA-256 du fichier :** `{before_hash}`",
        "- **Mode :** SQLite `mode=ro` et `PRAGMA query_only=ON`; aucune migration ni écriture.",
        "- **Processus applicatif :** aucun backend applicatif détecté pendant l’audit. La cible est le fichier local configuré, pas une preuve de la base d’une instance en cours d’exécution.",
        "- **Données omises :** noms, SKU, prix et contenu commercial. Les quantités individuelles des mouvements ne sont pas publiées; leur présence/absence est comptée.",
        "- **Normalisation du diagnostic :** trim + casse + alias codés dans le script; aucun facteur ni équivalence métier n’est inféré.",
        "",
        "## Résumé",
        "",
        f"- Produits : **{len(products)}**",
        f"- Soldes : **{balance_total}**",
        f"- Mouvements : **{movement_total}**",
        f"- Lignes `product_units` : **{product_unit_total}**",
        f"- Règles `unit_conversion_rules` : **{legacy_rule_total}**",
        "",
        "| Classe | Nombre | Exemples (IDs techniques, max. 10) |",
        "|---|---:|---|",
    ]
    for category in ("cohérent", "historique incomplet", "contradictoire", "non analysable"):
        examples = [row["id"] for row in products if row["category"] == category][:10]
        lines.append(
            f"| {category} | {categories[category]} | "
            f"{', '.join(f'`{item}`' for item in examples) or '—'} |"
        )
    lines.extend([
        "",
        "### Drapeaux observés",
        "",
        "| Divergence | Produits affectés |",
        "|---|---:|",
    ])
    for reason, count in sorted(flags.items(), key=lambda item: (-item[1], item[0])):
        lines.append(f"| {reason.replace('|', '\\|')} | {count} |")
    lines.extend([
        "",
        "## Évaluation et produits à qualifier",
        "",
        f"- **Contradictions de base/sources détectées :** {categories['contradictoire']}.",
        f"- **Produits non analysables :** {categories['non analysable']}.",
        f"- **Produits à qualifier avant migration :** "
        f"{categories['historique incomplet'] + categories['contradictoire'] + categories['non analysable']}.",
        "- `historique incomplet` signale une preuve manquante, pas une consigne de convertir ou modifier les données.",
        "- Pour les produits ci-dessous, conserver les quantités/mouvements tels quels; toute réparation requiert une règle approuvée.",
        "",
        "| Classe à revoir | Product IDs |",
        "|---|---|",
    ])
    for category in ("historique incomplet", "contradictoire", "non analysable"):
        ids = [row["id"] for row in products if row["category"] == category]
        lines.append(
            f"| {category} | {', '.join(f'`{item}`' for item in ids) or '—'} |"
        )
    lines.extend([
        "",
        "### Risque",
        "",
        f"Sur cet échantillon local de {len(products)} produits, le diagnostic ne trouve "
        f"pas de conflit explicitement détecté entre les bases produit et les unités de solde "
        f"({categories['contradictoire']} produit(s) contradictoires). "
        f"{categories['historique incomplet']} produit(s) ont néanmoins des mouvements dont le "
        "snapshot unité/quantité est incomplet. Le risque de réinterprétation des soldes est "
        "donc non démontré dans cet échantillon, mais l’historique de conversion demeure "
        "partiellement invérifiable. La divergence du résolveur connue par l’audit statique "
        "reste un risque runtime indépendant de cet inventaire.",
        f"Cet échantillon de {len(products)} produits est la base locale configurée du backend; il ne démontre "
        "pas la cohérence d’autres installations ou de données de production.",
        "",
        "## Détail par produit",
        "",
        "Les unités et relations sont affichées pour permettre la revue. Pour `stock_movements`, les quantités brutes sont volontairement masquées; les colonnes indiquent le nombre de quantités saisies/converties présentes ou manquantes.",
        "",
        "| Product ID | Classe | Motif(s) | JSON / base | Règles JSON | `base_unit` | `unit_system` | Soldes (n; unités) | Mouvements (n; unités `unite`) | Unités saisies | Quantité saisie présente/manquante | Quantité convertie présente/manquante | `product_units` | `unit_conversion_rules` legacy | Règles JSON invalides |",
        "|---|---|---|---|---|---|---|---|---|---|---:|---:|---|---|---|",
    ])
    for row in products:
        fields = [
            row["id"], row["category"], row["reason"],
            f"{row['attribute_status']} / {row['attribute_base']}",
            row["rules"],
            row["product_base"], row["legacy_base"],
            f"{row['balance_count']}; {row['balance_units']}",
            f"{row['movement_count']}; {row['movement_units']}",
            row["entered_units"],
            f"{row['entered_qty_present']}/{row['entered_qty_missing']}",
            f"{row['converted_qty_present']}/{row['converted_qty_missing']}",
            f"{row['product_unit_count']}; {row['product_units']}",
            f"{row['legacy_rule_count']}; {row['legacy_rules']}",
            row["attribute_issues"],
        ]
        lines.append("| " + " | ".join(value.replace("|", "\\|").replace("\n", " ") for value in fields) + " |")
    lines.extend([
        "",
        "## Reproductibilité et limites",
        "",
        "Depuis la racine du dépôt, exécuter :",
        "",
        "```powershell",
        "py -3 tools\\diagnose_product_unit_data.py `",
        "  'D:\\DigilutionProjects\\SMP Lite\\MyStocky_backend\\smplite.db' `",
        "  --output 'docs\\architecture\\S18.4_PRODUCT_UNIT_DATA_DIAGNOSTIC.md'",
        "```",
        "",
        "Le script exige les cinq tables/colonnes attendues, ouvre uniquement le fichier explicite en `mode=ro`, active `query_only`, vérifie le chemin ouvert par SQLite et ne lance aucun code applicatif. Il s’arrête si ces garanties ne sont pas respectées.",
        "",
        "La classification est un diagnostic conservateur, pas une réparation. `cohérent` signifie seulement qu’aucune divergence vérifiée par le script n’a été trouvée; cela ne prouve ni l’usage runtime des tables legacy, ni la validité métier d’une unité inconnue. Les facteurs/règles existants nécessitent revue pour être considérés normatifs. Les quantités de mouvement individuelles sont volontairement exclues.",
        "",
        "Les produits classés `contradictoire`, `historique incomplet` ou `non analysable` nécessitent une qualification manuelle avant toute migration. Aucun produit n’est automatiquement corrigé.",
        "",
    ])
    return "\n".join(lines)


def main() -> int:
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("database", type=Path, help="SQLite file to open explicitly in read-only mode")
    parser.add_argument("--output", type=Path, help="Write the Markdown report to this path; default: stdout")
    args = parser.parse_args()
    try:
        database = args.database.resolve(strict=True)
        if not database.is_file():
            raise RuntimeError(f"Not a regular database file: {database}")
        if args.output and args.output.resolve() == database:
            raise RuntimeError("Report output must not be the SQLite database file")
        before_hash = sha256(database)
        with open_read_only(database) as connection:
            verify_schema(connection)
            rows, categories, flags = inventory(connection)
        after_hash = sha256(database)
        if before_hash != after_hash:
            raise RuntimeError("Database file hash changed during the read-only diagnostic")
        report = render_report(database, before_hash, rows, categories, flags)
        if args.output:
            output = args.output.resolve()
            output.parent.mkdir(parents=True, exist_ok=True)
            output.write_text(report, encoding="utf-8", newline="\n")
            print(f"REPORT={output}")
        else:
            print(report)
        print(
            "COUNTS=" + json.dumps(
                {"products": len(rows), **dict(categories)},
                ensure_ascii=False,
                sort_keys=True,
            ),
            file=sys.stderr,
        )
        return 0
    except (OSError, sqlite3.Error, RuntimeError) as error:
        print(f"Read-only unit inventory failed: {error}", file=sys.stderr)
        return 2


if __name__ == "__main__":
    raise SystemExit(main())
