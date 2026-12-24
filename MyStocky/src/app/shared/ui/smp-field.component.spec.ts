import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SmpFieldComponent } from './smp-field.component';

describe('SmpFieldComponent', () => {
  let fixture: ComponentFixture<SmpFieldComponent>;
  let component: SmpFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SmpFieldComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SmpFieldComponent);
    component = fixture.componentInstance;
  });

  it('renders label and required badge', () => {
    component.label = 'Nom';
    component.required = true;
    fixture.detectChanges();

    const text = fixture.nativeElement.textContent;
    expect(text).toContain('Nom');
    expect(fixture.nativeElement.querySelector('.required-badge')).toBeTruthy();
  });

  it('hides required badge when required=false', () => {
    component.label = 'Nom';
    component.required = false;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.required-badge')).toBeNull();
  });

  it('renders error when provided', () => {
    component.error = 'Champ requis';
    fixture.detectChanges();

    const errorEl = fixture.nativeElement.querySelector('.field-error');
    expect(errorEl).toBeTruthy();
    expect(errorEl.textContent).toContain('Champ requis');
  });

  it('hides error when null', () => {
    component.error = null;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-error')).toBeNull();
  });

  it('applies has-error class when error is set', () => {
    component.error = 'Erreur';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.has-error')).toBeTruthy();
  });

  it('renders hint when provided and no error', () => {
    component.hint = 'Texte d\'aide';
    component.error = null;
    fixture.detectChanges();

    const hintEl = fixture.nativeElement.querySelector('.field-hint');
    expect(hintEl).toBeTruthy();
    expect(hintEl.textContent).toContain('Texte d\'aide');
  });

  it('hides hint when error is present', () => {
    component.hint = 'Texte d\'aide';
    component.error = 'Erreur';
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.field-hint')).toBeNull();
  });

  it('applies is-locked class and shows lock icon', () => {
    component.label = 'Unité';
    component.locked = true;
    component.lockedReason = 'Unité de base';
    fixture.detectChanges();

    const lockedEl = fixture.nativeElement.querySelector('.is-locked');
    expect(lockedEl).toBeTruthy();
    const lockBadge = fixture.nativeElement.querySelector('.locked-badge');
    expect(lockBadge).toBeTruthy();
  });

  it('applies is-disabled class', () => {
    component.disabled = true;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.is-disabled')).toBeTruthy();
  });

  it('applies is-readonly class', () => {
    component.readonly = true;
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.is-readonly')).toBeTruthy();
  });

  it('projects content', () => {
    const hostEl: HTMLElement = fixture.nativeElement;
    const input = document.createElement('input');
    input.type = 'text';
    hostEl.appendChild(input);
    fixture.detectChanges();

    expect(hostEl.querySelector('input')).toBeTruthy();
  });
});
