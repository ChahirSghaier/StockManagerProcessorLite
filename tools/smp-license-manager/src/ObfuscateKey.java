import java.util.Base64;

public class ObfuscateKey {
    static final String XOR_SEED = "SMPL|LICENSE|ACTIVATION|RSA";

    public static void main(String[] args) {
        String pubB64 = args[0];
        byte[] raw = Base64.getDecoder().decode(pubB64);
        byte[] key = XOR_SEED.getBytes();
        for (int i = 0; i < raw.length; i++) {
            raw[i] ^= key[i % key.length];
        }
        String xorB64 = Base64.getEncoder().encodeToString(raw);
        System.out.println("XOR_B64 = \"" + xorB64 + "\"");

        byte[] check = Base64.getDecoder().decode(xorB64);
        for (int i = 0; i < check.length; i++) {
            check[i] ^= key[i % key.length];
        }
        String checkB64 = Base64.getEncoder().encodeToString(check);
        System.out.println("Match: " + pubB64.equals(checkB64));
    }
}
