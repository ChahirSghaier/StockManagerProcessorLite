import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CustomerSearchSelectorComponent } from './customer-search-selector.component';
import { CustomerRepository } from '../../../features/invoices/data/customer.repository';
import { Customer } from '../../../features/invoices/models/customer.model';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { of, Observable } from 'rxjs';
import { PagedResponse } from '@core/models/paged-response.model';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

describe('CustomerSearchSelectorComponent', () => {
  let component: CustomerSearchSelectorComponent;
  let fixture: ComponentFixture<CustomerSearchSelectorComponent>;
  let mockRepo: jasmine.SpyObj<CustomerRepository>;

  const mockPage = (term: string): PagedResponse<Customer> => ({
    content: term === 'dupont'
      ? [{ id: 1, code: 'C001', fullName: 'Dupont Jean', phone: '55123456', email: 'jean@test.tn', active: true }]
      : term === '55123456'
        ? [{ id: 2, code: 'C002', fullName: 'Dupont Jean', phone: '55123456', email: 'jean@test.tn', active: true }]
        : [],
    page: 0,
    pageSize: 10,
    totalElements: 1,
    totalPages: 1,
    hasNext: false,
    hasPrevious: false,
  });

  beforeEach(async () => {
    mockRepo = jasmine.createSpyObj('CustomerRepository', ['listByQuery']);
    mockRepo.listByQuery.and.callFake((query: { search?: string }) => of(mockPage(query.search ?? '')));

    await TestBed.configureTestingModule({
      imports: [
        CustomerSearchSelectorComponent,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
      providers: [
        { provide: CustomerRepository, useValue: mockRepo },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(CustomerSearchSelectorComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('creates the component', () => {
    expect(component).toBeTruthy();
  });

  it('searches by name', (done) => {
    component.searchTerm = 'dupont';
    component.onSearchInput();
    setTimeout(() => {
      expect(mockRepo.listByQuery).toHaveBeenCalledWith(jasmine.objectContaining({ search: 'dupont', page: 0, pageSize: 10 }));
      expect(component.results().length).toBe(1);
      expect(component.results()[0].fullName).toBe('Dupont Jean');
      done();
    }, 400);
  });

  it('searches by phone', (done) => {
    component.searchTerm = '55123456';
    component.onSearchInput();
    setTimeout(() => {
      expect(component.results().length).toBe(1);
      done();
    }, 400);
  });

  it('selects customer on click', () => {
    spyOn(component.select, 'emit');
    const customer: Customer = { id: 1, code: 'C001', fullName: 'Dupont Jean', phone: '55123456', email: 'jean@test.tn', active: true };
    component.selectCustomer(customer);
    expect(component.select.emit).toHaveBeenCalledWith(customer);
  });

  it('closes dropdown on Escape', () => {
    component.results.set([{ id: 1, code: 'A', fullName: 'A', active: true } as Customer]);
    component.showDropdown = true;
    component.onKeydown(new KeyboardEvent('keydown', { key: 'Escape' }));
    expect(component.showDropdown).toBeFalse();
  });

  it('navigates with ArrowDown', () => {
    component.results.set([
      { id: 1, code: 'A', fullName: 'A', active: true } as Customer,
      { id: 2, code: 'B', fullName: 'B', active: true } as Customer,
    ]);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex).toBe(0);
    component.onKeydown(new KeyboardEvent('keydown', { key: 'ArrowDown' }));
    expect(component.highlightedIndex).toBe(1);
  });

  it('exposes the customer search as a keyboard-accessible combobox and listbox', () => {
    (fixture.nativeElement.querySelector('.cs-pill') as HTMLButtonElement).click();
    component.results.set([
      { id: 1, code: 'A', fullName: 'A', active: true } as Customer,
      { id: 2, code: 'B', fullName: 'B', active: true } as Customer,
    ]);
    fixture.detectChanges();

    const input = fixture.nativeElement.querySelector('[role="combobox"]') as HTMLInputElement;
    expect(input.getAttribute('aria-expanded')).toBe('true');
    expect(input.getAttribute('aria-controls')).toBe(component.listboxId);
    expect(fixture.nativeElement.querySelector(`#${component.listboxId}[role="listbox"]`)).toBeTruthy();

    input.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
    fixture.detectChanges();

    expect(input.getAttribute('aria-activedescendant')).toBe(component.optionId(0));
    expect(fixture.nativeElement.querySelector(`#${component.optionId(0)}[role="option"]`)).toBeTruthy();
  });

  it('shows a retryable message when customer search fails', () => {
    mockRepo.listByQuery.and.returnValue(new Observable((subscriber) => subscriber.error(new Error('offline'))));
    (fixture.nativeElement.querySelector('.cs-pill') as HTMLButtonElement).click();
    fixture.detectChanges();

    expect(component.searchFailed()).toBeTrue();
    expect(fixture.nativeElement.querySelector('[role="alert"]')).toBeTruthy();
    expect(fixture.nativeElement.querySelector('.cs-error button')).toBeTruthy();
  });

  it('clears selection', () => {
    spyOn(component.select, 'emit');
    component.selected = { id: 1, code: 'C001', fullName: 'Dupont', active: true };
    component.clearSelection();
    expect(component.select.emit).toHaveBeenCalledWith(null);
    expect(component.selected).toBeNull();
  });

  it('toggles dropdown', () => {
    expect(component.showDropdown).toBeFalse();
    component.toggleDropdown();
    expect(component.showDropdown).toBeTrue();
    component.toggleDropdown();
    expect(component.showDropdown).toBeFalse();
  });

  it('shows empty state when no results', (done) => {
    component.searchTerm = 'zzzzzz';
    component.onSearchInput();
    setTimeout(() => {
      expect(component.results().length).toBe(0);
      done();
    }, 400);
  });
});
