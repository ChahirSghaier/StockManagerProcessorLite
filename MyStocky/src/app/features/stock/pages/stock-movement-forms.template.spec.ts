import { CUSTOM_ELEMENTS_SCHEMA, Type } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule } from '@angular/forms';
import { ActivatedRoute, RouterLink, provideRouter } from '@angular/router';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { NEVER, of } from 'rxjs';
import { ToastService } from '../../../core/services/toast.service';
import { ProductRepository } from '../../products/data/product.repository';
import { StockEntryPage } from './entry/entry.page';
import { StockExitPage } from './exit/exit.page';
import { ProductSummary } from '../../products/models/product.model';
import { LocationStore } from '../stores/location.store';
import { StockMovementStore } from '../stores/stock-movement.store';

const PRODUCT: ProductSummary = {
  id: 'stock-form-product',
  designation: 'Test product',
  reference: 'SKU-TEST',
  stockTotal: 5,
  active: true,
  unit: 'PIECE',
  unitHierarchy: { baseUnit: 'piece', availableUnits: ['piece'], rules: [], salePrices: {}, purchasePrices: {} },
  stockByUnit: {
    piece: {
      unit: 'piece',
      totalQuantity: 5,
      primaryLocation: 'STORE',
      locations: [{ code: 'STORE', label: 'Store', quantity: 5 }],
    },
  },
};

const LOCATION = {
  code: 'STORE', label: 'Store', productCount: 1, movementCount: 0,
  configured: true, active: true, displayOrder: 1, childrenCount: 0,
};

async function renderForm<T>(component: Type<T>, operation?: string): Promise<ComponentFixture<T>> {
  const repository = { getById: jasmine.createSpy('getById').and.returnValue(of(PRODUCT)) };
  const locationStore = { activeLocations: () => [LOCATION], loadActive: jasmine.createSpy('loadActive') };

  TestBed.configureTestingModule({
    imports: [component],
    schemas: [CUSTOM_ELEMENTS_SCHEMA],
    providers: [
      provideRouter([]),
      { provide: ProductRepository, useValue: repository },
      { provide: LocationStore, useValue: locationStore },
      { provide: StockMovementStore, useValue: { entry: () => of({ success: true }), initialize: () => of({ success: true }), exit: () => of({ success: true }) } },
      { provide: ToastService, useValue: { success: jasmine.createSpy('success'), error: jasmine.createSpy('error') } },
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { queryParamMap: { get: (key: string) => key === 'productId' ? PRODUCT.id : key === 'operation' ? operation ?? null : null } } },
      },
      {
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: NEVER,
          onTranslationChange: NEVER,
          onFallbackLangChange: NEVER,
          get: (key: string) => of(key),
          instant: (key: string) => key,
        },
      },
    ],
  });
  TestBed.overrideComponent(component, {
    set: { imports: [CommonModule, FormsModule, RouterLink, TranslatePipe], schemas: [CUSTOM_ELEMENTS_SCHEMA] },
  });
  await TestBed.compileComponents();

  const fixture = TestBed.createComponent(component);
  fixture.detectChanges();
  return fixture;
}

describe('Stock entry and exit form template integration', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('registers every native entry ngModel field in its parent form', async () => {
    const fixture = await renderForm(StockEntryPage, 'entry');
    fixture.componentInstance.currentStep.set(1);
    fixture.detectChanges();
    const controls = Array.from(fixture.nativeElement.querySelectorAll('form input[name], form select[name]')) as HTMLElement[];

    expect(controls.length).toBe(4);
    expect(controls.map(control => control.getAttribute('name'))).toEqual([
      'entryMovementDate', 'entryMotif', 'entryReference', 'entryNotes',
    ]);
    fixture.destroy();
  });

  it('registers every native exit ngModel field in its parent form', async () => {
    const fixture = await renderForm(StockExitPage);
    const stepOneControls = Array.from(fixture.nativeElement.querySelectorAll('form input[name], form select[name]')) as HTMLElement[];
    fixture.componentInstance.currentStep.set(1);
    fixture.detectChanges();
    const stepTwoControls = Array.from(fixture.nativeElement.querySelectorAll('form input[name], form select[name]')) as HTMLElement[];

    expect(stepOneControls.map(control => control.getAttribute('name'))).toEqual(['exitMotif', 'exitMovementDate']);
    expect(stepTwoControls.map(control => control.getAttribute('name'))).toEqual(['exitNotes']);
    fixture.destroy();
  });

  it('renders the active entry step and moves keyboard focus when advancing', async () => {
    const fixture = await renderForm(StockEntryPage, 'entry');
    document.body.appendChild(fixture.nativeElement);
    const progress = fixture.nativeElement.querySelector('.wizard-meter');

    expect(progress.getAttribute('aria-valuenow')).toBe('1');
    expect(fixture.nativeElement.querySelector('.wizard-steps li[aria-current="step"]')).toBeTruthy();

    fixture.componentInstance.selectedLocation.set('STORE');
    fixture.componentInstance.nextStep();
    fixture.detectChanges();
    await new Promise(resolve => setTimeout(resolve, 0));

    const headings = fixture.nativeElement.querySelectorAll('.workflow-step h2') as NodeListOf<HTMLElement>;
    const quantityHeading = Array.from(headings)
      .find(heading => heading.textContent?.includes('stock.movement.entry.step_quantity') ?? false) ?? null;
    expect(fixture.nativeElement.querySelector('.wizard-meter').getAttribute('aria-valuenow')).toBe('2');
    expect(quantityHeading?.getAttribute('tabindex')).toBe('-1');
    expect(document.activeElement).toBe(quantityHeading);
    fixture.destroy();
    fixture.nativeElement.remove();
  });
});
