import fr from '../../../../assets/i18n/fr.json';
import en from '../../../../assets/i18n/en.json';
import ar from '../../../../assets/i18n/ar.json';

describe('Inventory count translations', () => {
  it('provides count-page labels in French, English and Arabic', () => {
    for (const locale of [fr, en, ar]) {
      expect(locale.inventory.session.count.location_label).toBeTruthy();
      expect(locale.inventory.session.count.location_ph).toBeTruthy();
      expect(locale.inventory.session.count.global_progress).toBeTruthy();
      expect(locale.inventory.session.count.select_location_hint).toBeTruthy();
      expect(locale.inventory.session.count.submit_btn).toBeTruthy();
    }
    expect(fr.inventory.session.count.location_label).toBe('Emplacement');
    expect(en.inventory.session.count.location_label).toBe('Location');
    expect(ar.inventory.session.count.location_label).toBe('الموقع');
  });

  it('resolves the save-count action at the key used by the inventory detail page', () => {
    expect(fr.inventory.session.action.save_count).toBe('Enregistrer le comptage');
    expect(en.inventory.session.action.save_count).toBe('Save count');
    expect(ar.inventory.session.action.save_count).toBe('حفظ الجرد');
  });

  it('provides a localized message that confirms count input is retained after a save error', () => {
    expect(fr.inventory.session.count.save_error).toContain('saisie est conservée');
    expect(en.inventory.session.count.save_error).toContain('entry has been kept');
    expect(ar.inventory.session.count.save_error).toContain('الاحتفاظ بالقيمة');
  });
});
