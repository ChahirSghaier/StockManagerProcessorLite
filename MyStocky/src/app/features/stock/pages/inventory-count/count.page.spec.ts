import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CommonModule } from '@angular/common';
import { FormsModule, NgForm } from '@angular/forms';
import { NO_ERRORS_SCHEMA } from '@angular/core';
import { TranslatePipe, TranslateService } from '@ngx-translate/core';
import { By } from '@angular/platform-browser';
import { NEVER, of } from 'rxjs';
import { InventoryStore } from '../../stores/inventory.store';
import { ToastService } from '../../../../core/services/toast.service';
import { CountPage } from './count.page';

const line = (productId: string, expected: number) => ({
  productId,
  sku: `SKU-${productId}`,
  label: `Produit ${productId}`,
  unit: 'piece',
  expectedQuantity: expected,
});

function createPage(lines = [line('A', 10), line('B', 5)]) {
  const store = {
    lines: signal(lines),
    activeLocations: signal([{ code: 'RAYON-1', label: 'Rayon 1' }]),
    loading: signal(false),
    error: signal<string | null>(null),
    loadLocations: jasmine.createSpy('loadLocations'),
    loadInventory: jasmine.createSpy('loadInventory'),
    adjust: jasmine.createSpy('adjust').and.returnValue(of(null)),
  } as unknown as InventoryStore;
  const toast = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']);

  TestBed.configureTestingModule({
    providers: [
      { provide: InventoryStore, useValue: store },
      { provide: ToastService, useValue: toast },
      { provide: TranslateService, useValue: { instant: (k: string) => k } },
    ],
  });

  const page: CountPage = TestBed.runInInjectionContext(() => new CountPage());
  return { page, store, toast };
}

describe('CountPage (Lot E R38)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders named, product-specific count inputs inside the form', async () => {
    const store = {
      lines: signal([line('A', 10), line('B', 5)]),
      activeLocations: signal([{ code: 'RAYON-1', label: 'Rayon 1' }]),
      loading: signal(false),
      error: signal<string | null>(null),
      loadLocations: jasmine.createSpy('loadLocations'),
      loadInventory: jasmine.createSpy('loadInventory'),
      adjust: jasmine.createSpy('adjust').and.returnValue(of(null)),
    } as unknown as InventoryStore;

    TestBed.configureTestingModule({
      imports: [CountPage],
      schemas: [NO_ERRORS_SCHEMA],
      providers: [
        { provide: InventoryStore, useValue: store },
        { provide: ToastService, useValue: jasmine.createSpyObj('ToastService', ['success', 'error', 'warning', 'info']) },
        {
          provide: TranslateService,
          useValue: {
            currentLang: 'fr',
            onLangChange: NEVER,
            onTranslationChange: NEVER,
            onFallbackLangChange: NEVER,
            get: (key: string, params?: { count?: number }) => of(params?.count === undefined ? key : `${key}:${params.count}`),
            instant: (key: string) => key,
          },
        },
      ],
    });
    TestBed.overrideComponent(CountPage, {
      set: {
        imports: [CommonModule, FormsModule, TranslatePipe],
        schemas: [NO_ERRORS_SCHEMA],
      },
    });

    const fixture: ComponentFixture<CountPage> = TestBed.createComponent(CountPage);
    fixture.componentInstance.selectedLocation.set('RAYON-1');
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();

    const form = fixture.debugElement.query(By.directive(NgForm)).injector.get(NgForm);
    const inputs = Array.from(fixture.nativeElement.querySelectorAll('input.counted-input')) as HTMLInputElement[];
    expect(Object.keys(form.controls)).toEqual(['counted-A', 'counted-B']);
    expect(inputs[0].getAttribute('aria-label')).toContain('Produit A');
    expect(fixture.nativeElement.textContent).toContain('stock.dashboard.count.products_to_count:2');
    fixture.destroy();
  });

  it('reports no changes when every line matches the expected quantity', () => {
    const { page } = createPage();

    expect(page.hasChanges()).toBeFalse();
  });

  it('reports changes as soon as a counted quantity differs from expected', () => {
    const { page } = createPage();
    page.setCounted('A', 12);

    expect(page.hasChanges()).toBeTrue();
  });

  it('reports changes when a counted quantity stays equal to expected after other edits', () => {
    const { page } = createPage();
    page.setCounted('A', 10);
    page.setCounted('B', 4);

    expect(page.hasChanges()).toBeTrue();
  });

  it('does not submit when no line differs and warns the user instead of failing silently (R38)', () => {
    const { page, store, toast } = createPage();
    page.selectedLocation.set('RAYON-1');

    page.submitCount();

    expect(store.adjust).not.toHaveBeenCalled();
    expect(toast.info).toHaveBeenCalledWith('stock.dashboard.count.no_changes');
  });

  it('submits only the lines that actually differ', () => {
    const { page, store } = createPage();
    page.setCounted('A', 0);
    page.selectedLocation.set('RAYON-1');

    page.submitCount();

    expect(store.adjust).toHaveBeenCalledWith(jasmine.objectContaining({
      locationId: 'RAYON-1',
      items: [jasmine.objectContaining({ productId: 'A', countedQuantity: 0 })],
    }));
  });
});
