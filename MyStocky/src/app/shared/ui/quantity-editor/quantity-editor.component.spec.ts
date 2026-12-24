import { ComponentFixture, TestBed } from '@angular/core/testing';
import { QuantityEditorComponent } from './quantity-editor.component';

describe('QuantityEditorComponent', () => {
  let fixture: ComponentFixture<QuantityEditorComponent>;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [QuantityEditorComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(QuantityEditorComponent);
    fixture.componentRef.setInput('quantityLabel', 'Quantité');
    fixture.componentRef.setInput('incrementLabel', 'Augmenter la quantité');
    fixture.componentRef.setInput('decrementLabel', 'Diminuer la quantité');
    fixture.detectChanges();
  });

  it('uses the supplied localized labels for quantity controls', () => {
    expect(fixture.nativeElement.querySelector('.qty-input').getAttribute('aria-label')).toBe('Quantité');
    expect(fixture.nativeElement.querySelector('.qty-btn').getAttribute('aria-label')).toBe('Diminuer la quantité');
    expect(fixture.nativeElement.querySelectorAll('.qty-btn')[1].getAttribute('aria-label')).toBe('Augmenter la quantité');
  });
});
