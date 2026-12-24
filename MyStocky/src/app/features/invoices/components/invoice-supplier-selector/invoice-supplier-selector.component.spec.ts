import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InvoiceSupplierSelectorComponent } from './invoice-supplier-selector.component';
import { SupplierRepository } from '../../data/supplier.repository';
import { SupplierSummary } from '../../models/supplier-summary.model';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of } from 'rxjs';
import { PagedResponse } from '@core/models/paged-response.model';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

describe('InvoiceSupplierSelectorComponent', () => {
  let component: InvoiceSupplierSelectorComponent;
  let fixture: ComponentFixture<InvoiceSupplierSelectorComponent>;
  let mockRepo: jasmine.SpyObj<SupplierRepository>;

  const mockSupplier: SupplierSummary = {
    id: 's1',
    name: 'ABC Distribution',
    code: 'SUP001',
    matriculeFiscal: 'TN123456',
    phone: '+216 71 123 456',
    active: true,
  };

  const mockPage = (term: string): PagedResponse<SupplierSummary> => ({
    content: term === 'abc'
      ? [mockSupplier]
      : [],
    page: 0,
    pageSize: 10,
    totalElements: term === 'abc' ? 1 : 0,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });

  beforeEach(async () => {
    mockRepo = jasmine.createSpyObj('SupplierRepository', ['listByQuery', 'getById']);
    mockRepo.listByQuery.and.callFake((query: { search?: string }) => of(mockPage(query.search ?? '')));
    mockRepo.getById.and.callFake((id: string) => of({ ...mockSupplier, id }));

    await TestBed.configureTestingModule({
      imports: [
        InvoiceSupplierSelectorComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: SupplierRepository, useValue: mockRepo },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(InvoiceSupplierSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('associates the required error with the supplier search input', () => {
    fixture.componentRef.setInput('error', 'Supplier is required');
    fixture.detectChanges();

    const input: HTMLInputElement = fixture.nativeElement.querySelector('[role="combobox"]');
    const errorId = input.getAttribute('aria-describedby');
    const error = fixture.nativeElement.querySelector(`#${errorId}`);

    expect(input.getAttribute('aria-invalid')).toBe('true');
    expect(error).toBeTruthy();
    expect(error.textContent).toContain('Supplier is required');
  });

  it('searches suppliers by name', (done) => {
    const event = { target: { value: 'abc' } } as unknown as Event;
    component.onSearchInput(event);
    setTimeout(() => {
      expect(mockRepo.listByQuery).toHaveBeenCalledWith(jasmine.objectContaining({ search: 'abc', page: 0, pageSize: 10 }));
      expect(component.results().length).toBe(1);
      expect(component.results()[0].name).toBe('ABC Distribution');
      done();
    }, 400);
  });

  it('selects supplier and emits value', () => {
    spyOn(component.supplierChanged, 'emit');
    component.selectSupplier(mockSupplier);
    expect(component.value).toBe('s1');
    expect(component.selectedSupplier()?.name).toBe('ABC Distribution');
    expect(component.supplierChanged.emit).toHaveBeenCalledWith(mockSupplier);
  });

  it('clears selection', () => {
    spyOn(component.supplierChanged, 'emit');
    component.selectSupplier(mockSupplier);
    component.clearSelection();
    expect(component.value).toBeNull();
    expect(component.selectedSupplier()).toBeNull();
    expect(component.supplierChanged.emit).toHaveBeenCalledWith(null);
  });

  it('closes dropdown on Escape', () => {
    component.results.set([mockSupplier]);
    component.showDropdown.set(true);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.showDropdown()).toBeFalse();
    expect(component.editing).toBeFalse();
  });

  it('navigates with ArrowDown', () => {
    component.results.set([mockSupplier, { ...mockSupplier, id: 's2', name: 'XYZ' }]);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex()).toBe(0);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex()).toBe(1);
  });

  it('navigates with ArrowUp', () => {
    component.results.set([mockSupplier, { ...mockSupplier, id: 's2', name: 'XYZ' }]);
    component.highlightedIndex.set(1);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowUp' }));
    expect(component.highlightedIndex()).toBe(0);
  });

  it('selects with Enter key', () => {
    spyOn(component.supplierChanged, 'emit');
    component.results.set([mockSupplier]);
    component.highlightedIndex.set(0);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Enter' }));
    expect(component.value).toBe('s1');
    expect(component.supplierChanged.emit).toHaveBeenCalled();
  });

  it('enters edit mode from selected state', () => {
    component.value = 's1';
    component.selectedSupplier.set(mockSupplier);
    component.editing = false;
    component.enterEdit();
    expect(component.editing).toBeTrue();
  });

  it('does not enter edit when disabled', () => {
    component.disabled = true;
    component.value = 's1';
    component.editing = false;
    component.enterEdit();
    expect(component.editing).toBeFalse();
  });

  it('shows empty state when no results', (done) => {
    const event = { target: { value: 'zzz' } } as unknown as Event;
    component.onSearchInput(event);
    setTimeout(() => {
      expect(component.results().length).toBe(0);
      done();
    }, 400);
  });

  it('implements ControlValueAccessor', () => {
    spyOn(component as any, 'onChange');
    spyOn(component as any, 'onTouched');
    component.registerOnChange(() => {});
    component.registerOnTouched(() => {});
    component.setDisabledState(true);
    expect(component.disabled).toBeTrue();
  });

  it('writes value and loads supplier', () => {
    component.writeValue('s1');
    expect(component.value).toBe('s1');
    expect(mockRepo.getById).toHaveBeenCalledWith('s1');
  });

  it('writes null value clears supplier', () => {
    component.writeValue(null);
    expect(component.value).toBeNull();
    expect(component.selectedSupplier()).toBeNull();
  });
});
