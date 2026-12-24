import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { NumericPadComponent } from './numeric-pad.component';
import frMessages from '../../../assets/i18n/fr.json';
import enMessages from '../../../assets/i18n/en.json';
import arMessages from '../../../assets/i18n/ar.json';

describe('NumericPadComponent', () => {
  let fixture: ComponentFixture<NumericPadComponent>;
  let component: NumericPadComponent;
  let emitted: number[];

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [NumericPadComponent],
      providers: [{
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: NEVER,
          onTranslationChange: NEVER,
          onFallbackLangChange: NEVER,
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      }],
    }).compileComponents();
    fixture = TestBed.createComponent(NumericPadComponent);
    component = fixture.componentInstance;
    emitted = [];
    component.valueChange.subscribe((value) => emitted.push(value));
    fixture.detectChanges();
  });

  it('normalizes leading zeros and emits finite numeric values, including zero', () => {
    component.clearValue();
    component.appendDigit('0');
    component.appendDigit('0');
    component.appendDigit('0');
    component.appendDigit('5');

    expect(emitted[0]).toBe(0);
    expect(emitted[emitted.length - 1]).toBe(5);
    expect(component.renderedValue()).toBe('5');
    expect(emitted.every(Number.isFinite)).toBe(true);
  });

  it('replaces a prefilled value on the first key, then appends, and resynchronizes external edits', () => {
    fixture.componentRef.setInput('value', 1);
    fixture.detectChanges();
    component.appendDigit('3');
    expect(component.renderedValue()).toBe('3');
    expect(emitted[emitted.length - 1]).toBe(3);

    component.appendDigit('0');
    expect(component.renderedValue()).toBe('30');
    expect(emitted[emitted.length - 1]).toBe(30);

    fixture.componentRef.setInput('value', 12.5);
    fixture.detectChanges();
    component.appendDigit('4');
    expect(component.renderedValue()).toBe('4');
    expect(emitted[emitted.length - 1]).toBe(4);
  });

  it('accepts zero, a trailing decimal separator, and fractional input without losing its edit state', () => {
    component.clearValue();
    component.appendDigit('0');
    component.appendDecimal();
    expect(component.renderedValue()).toBe('0,');
    component.appendDigit('5');

    expect(emitted[emitted.length - 1]).toBe(0.5);
    expect(component.renderedValue()).toBe('0,5');
  });

  it('keeps only one decimal separator and rejects non-digits and non-finite input', () => {
    component.clearValue();
    component.appendDecimal();
    component.appendDigit('5');
    const count = emitted.length;
    component.appendDecimal();
    component.appendDigit('x');
    component.value = Number.POSITIVE_INFINITY;
    component.ngOnChanges({ value: { currentValue: Infinity } } as any);

    expect(component.renderedValue()).toBe('0,5');
    expect(emitted.length).toBe(count);
    expect(emitted.every(Number.isFinite)).toBe(true);
  });

  it('supports backspace and clear while preserving zero as a numeric value', () => {
    component.appendDigit('5');
    component.appendDecimal();
    component.appendDigit('2');
    component.removeLastDigit();
    expect(component.renderedValue()).toBe('5,');
    expect(emitted[emitted.length - 1]).toBe(5);

    component.clearValue();
    expect(component.renderedValue()).toBe('0');
    expect(emitted[emitted.length - 1]).toBe(0);
    expect((component as any).rawValue).toBe('');
  });

  it('blocks values above the parent-provided maximum and reports the limit', () => {
    fixture.componentRef.setInput('max', 5);
    fixture.detectChanges();
    const host = fixture.nativeElement as HTMLElement;
    const six = Array.from(host.querySelectorAll('.pad-key') as NodeListOf<HTMLButtonElement>)
      .find((button) => button.textContent?.trim() === '6')!;
    six.click();

    expect(component.limitReached).toBe(true);
    expect(emitted).toEqual([]);
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.pad-limit')?.textContent).toContain('5');
    expect(fixture.nativeElement.querySelector('[role="alert"]')?.textContent).toContain('shared.numeric_pad_limit_error');
  });

  it('blocks digits beyond configured precision and permits integer-only mode', () => {
    component.maxFractionDigits = 2;
    component.clearValue();
    component.appendDigit('1');
    component.appendDecimal();
    component.appendDigit('2');
    component.appendDigit('3');
    component.appendDigit('4');
    expect(component.precisionExceeded).toBe(true);
    expect(component.renderedValue()).toBe('1,23');
    expect(emitted[emitted.length - 1]).toBe(1.23);

    component.maxFractionDigits = 0;
    (component as any).rawValue = '2';
    component.appendDecimal();
    expect(component.canUseDecimals()).toBe(false);
    expect(component.precisionExceeded).toBe(true);
  });

  it('uses locale decimal separators and normalizes Arabic-Indic keyboard digits', () => {
    fixture.componentRef.setInput('locale', 'fr');
    fixture.detectChanges();
    expect(component.decimalSeparator).toBe(',');
    fixture.componentRef.setInput('locale', 'en');
    fixture.detectChanges();
    expect(component.decimalSeparator).toBe('.');
    fixture.componentRef.setInput('locale', 'ar');
    fixture.detectChanges();
    expect(component.decimalSeparator).toBe('٫');

    component.clearValue();
    const event = new KeyboardEvent('keydown', { key: '٣', bubbles: true, cancelable: true });
    fixture.nativeElement.querySelector('.numeric-pad').dispatchEvent(event);
    expect(event.defaultPrevented).toBe(true);
    expect(emitted[emitted.length - 1]).toBe(3);
  });

  it('handles localized keyboard decimals, backspace, and delete without emitting invalid numbers', () => {
    component.clearValue();
    const host = fixture.nativeElement.querySelector('.numeric-pad') as HTMLElement;
    const press = (key: string) => {
      const event = new KeyboardEvent('keydown', { key, bubbles: true, cancelable: true });
      host.dispatchEvent(event);
      return event;
    };

    press('1');
    const decimal = press(',');
    press('2');
    expect(decimal.defaultPrevented).toBe(true);
    expect(component.renderedValue()).toBe('1,2');
    expect(emitted[emitted.length - 1]).toBe(1.2);

    press('Backspace');
    expect(component.renderedValue()).toBe('1,');
    expect(emitted[emitted.length - 1]).toBe(1);
    press('Delete');
    expect(component.renderedValue()).toBe('0');
    expect(emitted[emitted.length - 1]).toBe(0);
    expect(emitted.every(Number.isFinite)).toBe(true);
  });

  it('hides the decimal key when the caller configures integer-only quantities', () => {
    fixture.componentRef.setInput('mode', 'QUANTITY');
    fixture.componentRef.setInput('maxFractionDigits', 0);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('[aria-label="shared.numeric_pad_decimal"]')).toBeNull();
    expect(fixture.nativeElement.querySelector('.pad-spacer')).toBeTruthy();
  });

  it('renders money and quantity context, accessible controls, and keeps digits LTR', () => {
    fixture.componentRef.setInput('mode', 'MONEY');
    fixture.componentRef.setInput('contextLabel', 'Montant reçu');
    fixture.componentRef.setInput('value', 18.2);
    fixture.componentRef.setInput('displayValue', '18,200');
    fixture.componentRef.setInput('unit', 'DT');
    fixture.componentRef.setInput('maxFractionDigits', 3);
    fixture.detectChanges();

    expect(fixture.nativeElement.querySelector('.numeric-pad.money')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.pad-context strong').textContent).toContain('Montant reçu');
    expect(fixture.nativeElement.querySelector('.pad-reading strong').textContent).toContain('18,200');
    expect(fixture.nativeElement.querySelector('.pad-reading strong').getAttribute('dir')).toBe('ltr');
    expect(fixture.nativeElement.querySelector('[aria-label="shared.numeric_pad_backspace"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('[aria-label="shared.numeric_pad_decimal"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('button[smpButton]')).toBeTruthy();
  });

  it('does not emit while disabled', () => {
    component.disabled = true;
    component.appendDigit('4');
    component.appendDecimal();
    component.removeLastDigit();
    component.clearValue();

    expect(emitted).toEqual([]);
  });

  it('has complete French, English, and Arabic labels and errors', () => {
    const locales = [frMessages, enMessages, arMessages] as unknown as Array<{ shared: Record<string, string> }>;
    const keys = [
      'numeric_pad_aria',
      'numeric_pad_keys',
      'numeric_pad_backspace',
      'numeric_pad_decimal',
      'numeric_pad_clear',
      'numeric_pad_available',
      'numeric_pad_limit_error',
      'numeric_pad_precision_error',
    ];
    for (const locale of locales) {
      for (const key of keys) {
        expect(locale.shared[key]).withContext(key).toBeTruthy();
        expect(locale.shared[key]).withContext(key).not.toContain('shared.');
      }
    }
  });
});
