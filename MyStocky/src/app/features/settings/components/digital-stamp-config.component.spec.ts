import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { DigitalStampService } from '../../../core/services/digital-stamp/digital-stamp.service';
import { DEFAULT_DIGITAL_STAMP_CONFIG } from '../../../core/services/digital-stamp/digital-stamp.model';
import { ToastService } from '../../../core/services/toast.service';
import { DigitalStampConfigComponent } from './digital-stamp-config.component';

function createComponent(overrides: Partial<DigitalStampService> = {}) {
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);
  const stampService = {
    getConfig: () => ({ ...DEFAULT_DIGITAL_STAMP_CONFIG }),
    setConfig: jasmine.createSpy('setConfig'),
    resetConfig: jasmine.createSpy('resetConfig'),
    generateStampHtml: jasmine.createSpy('generateStampHtml').and.returnValue(''),
    getPositionClass: (position: string) => `position-${position}`,
    getSizeClass: (size: string) => `size-${size}`,
    ...overrides,
  } as unknown as DigitalStampService;

  TestBed.configureTestingModule({
    providers: [
      { provide: DigitalStampService, useValue: stampService },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
    ],
  });

  const component: DigitalStampConfigComponent = TestBed.runInInjectionContext(() => new DigitalStampConfigComponent());
  return { component, toast, stampService };
}

describe('DigitalStampConfigComponent (Lot E R35)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('starts clean with no unsaved changes', () => {
    const { component } = createComponent();

    expect(component.dirty()).toBeFalse();
  });

  it('flags the form as dirty when a field changes', () => {
    const { component } = createComponent();
    component.config.companyName = 'Nouvelle enseigne';

    component.onChange();

    expect(component.dirty()).toBeTrue();
  });

  it('does not persist anything while typing (no auto-save)', () => {
    const { component, stampService } = createComponent();
    component.config.companyName = 'Nouvelle enseigne';

    component.onChange();

    expect(stampService.setConfig).not.toHaveBeenCalled();
  });

  it('persists and resets the dirty state only on save', () => {
    const { component, stampService, toast } = createComponent();
    component.config.companyName = 'Nouvelle enseigne';
    component.onChange();

    component.save();

    expect(stampService.setConfig).toHaveBeenCalledWith(component.config);
    expect(component.dirty()).toBeFalse();
    expect(toast.success).toHaveBeenCalledWith('settings.stamp_saved_title');
  });

  it('guards the reset behind a confirmation and only applies it on confirm', () => {
    const { component, stampService, toast } = createComponent();
    component.config.companyName = 'Nouvelle enseigne';

    component.reset();

    expect(component.showResetConfirm()).toBeTrue();
    expect(stampService.resetConfig).not.toHaveBeenCalled();

    component.doReset();

    expect(stampService.resetConfig).toHaveBeenCalled();
    expect(component.dirty()).toBeFalse();
    expect(toast.success).toHaveBeenCalledWith('settings.stamp_reset_success');
  });

  it('keeps the immediate enable toggle but aligns it with the current draft', () => {
    const { component, stampService } = createComponent();
    component.config.companyName = 'Nouvelle enseigne';

    component.toggleEnabled();

    expect(stampService.setConfig).toHaveBeenCalledWith(component.config);
    expect(component.dirty()).toBeFalse();
  });

  it('renders the preview from the draft without needing a save', () => {
    const { component } = createComponent();
    component.config.stampPosition = 'top-left';
    component.config.stampSize = 'large';

    expect(component.previewPositionClass()).toBe('position-top-left');
    expect(component.previewSizeClass()).toBe('size-large');
  });
});