import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient } from '@angular/common/http';
import { By } from '@angular/platform-browser';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { InvoiceLineGridComponent } from './invoice-line-grid.component';
import { MoneyDecimal } from '../../../../core/utils/money-decimal';

class FakeLoader implements TranslateLoader {
  getTranslation() {
    return of({});
  }
}

describe('InvoiceLineGridComponent', () => {
  let fixture: ComponentFixture<InvoiceLineGridComponent>;
  let component: InvoiceLineGridComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        InvoiceLineGridComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [provideHttpClient()],
    }).compileComponents();

    fixture = TestBed.createComponent(InvoiceLineGridComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('emptyActionLabel', 'Catalogue');
    fixture.detectChanges();
  });

  it('offers the catalogue action from the empty-cart state', () => {
    const action = fixture.debugElement.query(By.css('.empty-cart button'));
    expect(action).not.toBeNull();
    expect(action.nativeElement.textContent.trim()).toBe('Catalogue');
  });

  it('emits the empty-cart action when selected', () => {
    const emitted = jasmine.createSpy('emptyAction');
    component.emptyAction.subscribe(emitted);

    fixture.debugElement.query(By.css('.empty-cart button')).nativeElement.click();

    expect(emitted).toHaveBeenCalledTimes(1);
  });

  it('does not render the empty-cart action while lines are present', () => {
    fixture.componentRef.setInput('lines', [{
      designation: 'Product',
      unit: 'PIECE',
      quantity: 1,
      unitPrice: 10,
    }]);
    fixture.detectChanges();

    expect(fixture.debugElement.query(By.css('.empty-cart button'))).toBeNull();
  });

  it('keeps the line count in the footer without repeating the invoice total', () => {
    fixture.componentRef.setInput('lines', [{
      designation: 'Product',
      unit: 'PIECE',
      quantity: 1,
      unitPrice: 10,
    }]);
    fixture.detectChanges();

    const footer = fixture.nativeElement.querySelector('.line-footer span') as HTMLElement;
    expect(footer.textContent).toContain('1');
    expect(footer.textContent).not.toContain('10');
  });

  it('passes the exact line subtotal through to the editable row', () => {
    const exactSubtotal = MoneyDecimal.fromString('20.002');
    fixture.componentRef.setInput('lines', [{
      clientLineId: 'line-exact',
      designation: 'Product',
      unit: 'PIECE',
      quantity: 2,
      unitPrice: null,
    }]);
    fixture.componentRef.setInput('lineSubtotals', [exactSubtotal]);
    fixture.detectChanges();

    const row = fixture.debugElement.query(By.css('app-invoice-line-row'));
    expect(row.componentInstance.lineSubtotal).toBe(exactSubtotal);
  });
});
