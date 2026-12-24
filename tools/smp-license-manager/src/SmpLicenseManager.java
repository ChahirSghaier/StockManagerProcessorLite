import java.io.*;
import java.nio.charset.StandardCharsets;
import java.nio.file.*;
import java.security.*;
import java.security.spec.PKCS8EncodedKeySpec;
import java.time.LocalDate;
import java.util.Base64;
import java.util.UUID;

/**
 * SMP License Manager — vendor-only CLI tool to generate offline license activation codes.
 *
 * Usage:
 *   java SmpLicenseManager --machine-id SMPL-XXXX-XXXX-XXXX-XXXX --edition PROFESSIONAL --country TN [options]
 *
 * Options:
 *   --machine-id     (required) Machine fingerprint
 *   --edition        (required) Edition: STANDARD, PROFESSIONAL, PREMIUM
 *   --country        (required) ISO 3166-1 alpha-2 country code (TN, FR, DZ, etc.)
 *   --company-name   (optional) Company name
 *   --license-type   (optional) License type (default: LIFETIME)
 *   --product        (optional) Product code (default: SMPL)
 *   --generator      (optional) Generator version (default: 1.0.0)
 *   --private-key    (optional) Path to private key PEM file (default: private.pem)
 *   --output         (optional) Output file path (default: stdout)
 *
 * Output format: SMPL.v1.{base64url(payload)}.{base64url(signature)}
 */
public class SmpLicenseManager {

    private static final String AUTHOR  = "Sghaier Chahir";
    private static final String CONTACT = "+216 98 125 409";

    public static void main(String[] args) throws Exception {
        String machineId    = getArg(args, "--machine-id");
        String edition      = getArg(args, "--edition");
        String country      = getArg(args, "--country");
        String companyName  = getArg(args, "--company-name");
        String licenseType  = getArg(args, "--license-type", "LIFETIME");
        String product      = getArg(args, "--product", "SMPL");
        String generatorVer = getArg(args, "--generator", "1.1.0");
        String keyPath      = getArg(args, "--private-key", "private.pem");
        String outputPath   = getArg(args, "--output");

        if (machineId == null) {
            System.err.println("ERROR: --machine-id is required");
            printUsage();
            System.exit(1);
        }
        if (edition == null) {
            System.err.println("ERROR: --edition is required");
            printUsage();
            System.exit(1);
        }
        if (country == null) {
            System.err.println("ERROR: --country is required");
            printUsage();
            System.exit(1);
        }

        // Build JSON payload matching LicensePayload on backend
        String licenseId = UUID.randomUUID().toString().toLowerCase();
        String issueDate = LocalDate.now().toString();
        String payloadJson = String.format(
            "{\"licenseVersion\":1,\"licenseId\":\"%s\",\"product\":\"%s\",\"edition\":\"%s\"," +
            "\"country\":\"%s\",\"machineId\":\"%s\",\"companyName\":\"%s\",\"licenseType\":\"%s\"," +
            "\"generatorVersion\":\"%s\",\"issueDate\":\"%s\"}",
            escapeJson(licenseId), escapeJson(product), escapeJson(edition),
            escapeJson(country), escapeJson(machineId),
            companyName != null ? escapeJson(companyName) : "",
            escapeJson(licenseType), escapeJson(generatorVer), escapeJson(issueDate)
        );

        byte[] payloadBytes = payloadJson.getBytes(StandardCharsets.UTF_8);

        // Read private key PEM
        String pem = Files.readString(Paths.get(keyPath), StandardCharsets.UTF_8);
        PrivateKey privateKey = parsePrivateKey(pem);

        // Sign payload bytes with SHA256withRSA
        Signature sig = Signature.getInstance("SHA256withRSA");
        sig.initSign(privateKey);
        sig.update(payloadBytes);
        byte[] signatureBytes = sig.sign();

        // Base64URL-encode
        String payloadB64   = Base64.getUrlEncoder().withoutPadding().encodeToString(payloadBytes);
        String signatureB64 = Base64.getUrlEncoder().withoutPadding().encodeToString(signatureBytes);

        // Build activation code
        String activationCode = "SMPL.v1." + payloadB64 + "." + signatureB64;

        if (outputPath != null) {
            Files.writeString(Paths.get(outputPath), activationCode + "\n", StandardCharsets.UTF_8);
            System.out.println("Activation code written to: " + outputPath);
        } else {
            System.out.println(activationCode);
        }

        System.err.println("License ID : " + licenseId);
        System.err.println("Machine ID : " + machineId);
        System.err.println("Edition    : " + edition);
        System.err.println("Country    : " + country);
        System.err.println("Company    : " + (companyName != null ? companyName : "(none)"));
        System.err.println("Type       : " + licenseType);
        System.err.println("Issue date : " + issueDate);
        System.err.println();
        System.err.println("---");
        System.err.println("Author  : " + AUTHOR);
        System.err.println("Contact : " + CONTACT + " (WhatsApp)");
        System.err.println("Pour toute activation ou question, contactez le développeur.");
        System.err.println();
        System.err.println("--- CONSEILS D'UTILISATION ---");
        System.err.println("1. Copiez INTÉGRALEMENT le code d'activation (il commence par SMPL.v1....)");
        System.err.println("2. Collez-le dans le champ 'Code d'activation' de l'application");
        System.err.println("3. Conservez votre Machine ID pour toute demande de code");
        System.err.println("4. Après activation, vous serez redirigé vers le tableau de bord");
        System.err.println("5. Ce code est lié à cette machine uniquement (hardware binding)");
    }

    private static PrivateKey parsePrivateKey(String pem) throws Exception {
        // Strip PEM headers, footers, and whitespace
        String base64 = pem
            .replace("-----BEGIN PRIVATE KEY-----", "")
            .replace("-----END PRIVATE KEY-----", "")
            .replaceAll("\\s", "");
        byte[] encoded = Base64.getDecoder().decode(base64);
        PKCS8EncodedKeySpec spec = new PKCS8EncodedKeySpec(encoded);
        KeyFactory kf = KeyFactory.getInstance("RSA");
        return kf.generatePrivate(spec);
    }

    private static String escapeJson(String s) {
        return s.replace("\\", "\\\\")
                .replace("\"", "\\\"")
                .replace("\n", "\\n")
                .replace("\r", "\\r")
                .replace("\t", "\\t");
    }

    private static String getArg(String[] args, String key) {
        for (int i = 0; i < args.length - 1; i++) {
            if (args[i].equals(key)) return args[i + 1];
        }
        return null;
    }

    private static String getArg(String[] args, String key, String defaultValue) {
        String val = getArg(args, key);
        return val != null ? val : defaultValue;
    }

    private static void printUsage() {
        System.err.println();
        System.err.println("Usage: java SmpLicenseManager --machine-id <ID> --edition <ED> --country <CC> [options]");
        System.err.println();
        System.err.println("Required:");
        System.err.println("  --machine-id   Machine fingerprint (SMPL-XXXX-...)");
        System.err.println("  --edition      STANDARD | PROFESSIONAL | PREMIUM");
        System.err.println("  --country      ISO country code (TN, FR, DZ, ...)");
        System.err.println();
        System.err.println("Optional:");
        System.err.println("  --company-name Company name");
        System.err.println("  --license-type License type (default: LIFETIME)");
        System.err.println("  --product      Product code (default: SMPL)");
        System.err.println("  --generator    Generator version (default: 1.0.0)");
        System.err.println("  --private-key  Path to private key PEM (default: private.pem)");
        System.err.println("  --output       Output file path (default: stdout)");
    }
}
