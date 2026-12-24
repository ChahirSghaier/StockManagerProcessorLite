import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { CurrencyService } from '../../../core/services/currency.service';
import { ServicePriceDialogComponent } from './service-price-dialog.component';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) {
    return of({});
  }
}

describe('ServicePriceDialogComponent', () => {
  let fixture: ComponentFixture<ServicePriceDialogComponent>;
  let component: ServicePriceDialogComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        ServicePriceDialogComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: CurrencyService, useValue: { symbol: () => 'TND' } },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(ServicePriceDialogComponent);
    component = fixture.componentInstance;
  });

  it('creates the component closed without throwing (parentNode regression)', () => {
    fixture.componentRef.setInput('isOpen', false);
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(component.isOpen).toBeFalse();
    expect(fixture.nativeElement.querySelector('.modal-box')).toBeNull();
  });

  it('opens the modal and renders the focus trap without throwing', () => {
    const cancelSpy = jasmine.createSpy('cancel');
    component.cancel.subscribe(cancelSpy);
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
    const box = fixture.nativeElement.querySelector('.modal-box') as HTMLElement;
    expect(box).not.toBeNull();
    expect(() => component.onCancel()).not.toThrow();
    expect(cancelSpy).toHaveBeenCalled();
    fixture.componentRef.setInput('isOpen', false);
    expect(() => fixture.detectChanges()).not.toThrow();
    expect(fixture.nativeElement.querySelector('.modal-box')).toBeNull();
  });
});