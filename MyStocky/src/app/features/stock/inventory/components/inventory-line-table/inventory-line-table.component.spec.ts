import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { InventoryLineTableComponent } from './inventory-line-table.component';
import { InventorySessionLineResponse } from '../../models/inventory-session-line.model';
import { RecordCountRequest } from '../../models/inventory-session.model';

const LINES = [
  { id: 'line-1', productId: 'p1', label: 'Cafe soluble', sku: 'SKU-001', expectedQuantity: 10, countedQuantity: null, unit: 'PIECE' },
  { id: 'line-2', productId: 'p2', label: 'Sucre', sku: 'SKU-002', expectedQuantity: 5, countedQuantity: null, unit: 'PIECE' },
  { id: 'line-3', productId: 'p3', label: 'Lait', sku: 'SKU-003', expectedQuantity: 2, countedQuantity: null, unit: 'PIECE' },
] as unknown as InventorySessionLineResponse[];

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

describe('InventoryLineTableComponent (L-G R37 Enter moves focus to the next row)', () => {
  let fixture: ComponentFixture<InventoryLineTableComponent>;
  let component: InventoryLineTableComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [InventoryLineTableComponent, TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } })],
    });
    fixture = TestBed.createComponent(InventoryLineTableComponent);
    component = fixture.componentInstance;
    component.lines = LINES;
    component.showCountInput = true;
    fixture.detectChanges();
  });

  it('focuses the next row input when Enter is pressed on a row with a count', () => {
    const inputs = fixture.nativeElement.querySelectorAll('input') as NodeListOf<HTMLInputElement>;
    expect(inputs.length).toBe(3);

    inputs[0].value = '7';
    inputs[0].dispatchEvent(new Event('input'));
    inputs[0].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));

    expect(fixture.nativeElement.querySelectorAll('input')[1]).toBe(document.activeElement);
  });

  it('focuses the following row input via handleEnter on the second row', () => {
    component.handleEnter(LINES[1].id);
    expect(fixture.nativeElement.querySelectorAll('input')[2]).toBe(document.activeElement);
  });

  it('does not move focus past the last row', () => {
    const last = component.countInputs?.get(2);
    spyOn(last!, 'focus');
    component.handleEnter(LINES[2].id);
    expect(last!.focus).not.toHaveBeenCalled();
  });

  it('counts values and emits a countChange request on the counted event', () => {
    const requests: RecordCountRequest[] = [];
    const drafts: Array<{ lineId: string; value: number | null }> = [];
    component.countChange.subscribe(r => requests.push(r));
    component.countValueChange.subscribe((draft) => drafts.push(draft));

    component.onCounted('line-1', 12);
    const request = requests[0];

    expect(request).toEqual({ sessionId: '', productId: 'p1', unit: 'PIECE', countedQuantity: 12 });
    expect(drafts).toEqual([{ lineId: 'line-1', value: 12 }]);
  });

  it('uses parent-owned drafts, including an explicitly blank value', () => {
    component.countValues = { 'line-1': null };
    expect(component.countValue(LINES[0])).toBeNull();

    const drafts: Array<{ lineId: string; value: number | null }> = [];
    component.countValueChange.subscribe((draft) => drafts.push(draft));
    component.onValueChange('line-2', 17);

    expect(drafts).toEqual([{ lineId: 'line-2', value: 17 }]);
  });
});
