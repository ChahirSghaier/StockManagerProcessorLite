package ch.sghaier.mystocky.entities.users;

import org.junit.jupiter.api.Test;
import static org.junit.jupiter.api.Assertions.*;

class GenderTest {

    @Test
    void masculinEnumExists() {
        Gender g = Gender.valueOf("MASCULIN");
        assertNotNull(g);
        assertEquals("Homme", g.getLabel());
    }

    @Test
    void femininEnumExists() {
        Gender g = Gender.valueOf("FEMININ");
        assertNotNull(g);
        assertEquals("Femme", g.getLabel());
    }

    @Test
    void enumValuesCount() {
        assertEquals(2, Gender.values().length);
    }

    @Test
    void allGendersHaveNonBlankLabels() {
        for (Gender g : Gender.values()) {
            assertNotNull(g.getLabel());
            assertFalse(g.getLabel().isBlank());
        }
    }

    @Test
    void masculinNameIsMASCULIN() {
        assertEquals("MASCULIN", Gender.MASCULIN.name());
    }

    @Test
    void femininNameIsFEMININ() {
        assertEquals("FEMININ", Gender.FEMININ.name());
    }
}
