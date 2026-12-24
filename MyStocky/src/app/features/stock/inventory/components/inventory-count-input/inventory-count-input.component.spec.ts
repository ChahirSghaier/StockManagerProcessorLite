import { ComponentFixture, TestBed } from '@angular/core/testing';
import { InventoryCountInputComponent } from './inventory-count-input.component';
import { InventorySessionLineResponse } from '../../models/inventory-session-line.model';

const LINE = {
  productId: 'PROD-1',
  expectedQuantity: 10,
} as InventorySessionLineResponse;

describe('InventoryCountInputComponent (L-D R12 no negative count)', () => {
  let fixture: ComponentFixture<InventoryCountInputComponent>;
  let component: InventoryCountInputComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [InventoryCountInputComponent] });
    fixture = TestBed.createComponent(InventoryCountInputComponent);
    component = fixture.componentInstance;
    component.line = LINE;
  });

  it('accepts zero and positive counts as-is', () => {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    component.onInput({ target: { value: '7' } } as unknown as Event);
    expect(component.value).toBe(7);
    component.onInput({ target: { value: '0' } } as unknown as Event);
    expect(component.value).toBe(0);
    expect(input.value).toBe('');
  });

  it('clamps negative typed values to zero', () => {
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '-3';

    component.onInput({ target: input } as unknown as Event);

    expect(input.value).toBe('0');
    expect(component.value).toBe(0);
  });

  it('emits the clamped count on blur', () => {
    const emitted: { value: number | null } = { value: null };
    component.counted.subscribe((v: number) => (emitted.value = v));
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '-5';

    component.onInput({ target: input } as unknown as Event);
    component.onBlur();

    expect(emitted.value).toBe(0);
  });

  it('focuses the native input on focus() (L-G R37)', () => {
    fixture.detectChanges();
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;

    component.focus();

    expect(document.activeElement).toBe(input);
  });

  it('emits counted and enter on the Enter key (L-G R37)', () => {
    const counted: number[] = [];
    let enterCount = 0;
    component.counted.subscribe(v => counted.push(v));
    component.enter.subscribe(() => enterCount++);
    const input = fixture.nativeElement.querySelector('input') as HTMLInputElement;
    input.value = '4';

    component.onInput({ target: input } as unknown as Event);
    component.onEnter();

    expect(counted).toEqual([4]);
    expect(enterCount).toBe(1);
  });

  it('does not submit the same value again when moving focus on Enter blurs the input', () => {
    const counted: number[] = [];
    component.counted.subscribe(value => counted.push(value));
    component.value = 4;

    component.onEnter();
    component.onBlur();

    expect(counted).toEqual([4]);
  });

  it('does not suppress a later blur when Enter did not move focus', async () => {
    const counted: number[] = [];
    component.counted.subscribe(value => counted.push(value));
    component.value = 4;

    component.onEnter();
    await Promise.resolve();
    component.onBlur();

    expect(counted).toEqual([4, 4]);
  });

  it('does not emit on Enter without a value', () => {
    const counted: number[] = [];
    let enterCount = 0;
    component.counted.subscribe(v => counted.push(v));
    component.enter.subscribe(() => enterCount++);

    component.onEnter();

    expect(counted).toEqual([]);
    expect(enterCount).toBe(0);
  });
});
