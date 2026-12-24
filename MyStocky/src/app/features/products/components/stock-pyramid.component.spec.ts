import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateModule, TranslateService } from '@ngx-translate/core';
import { ProductCompositionService } from '../services/product-composition.service';
import { ProductSummary } from '../models/product.model';
import { StockPyramidComponent } from './stock-pyramid.component';

describe('StockPyramidComponent', () => {
  let fixture: ComponentFixture<StockPyramidComponent>;
  let component: StockPyramidComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [StockPyramidComponent, TranslateModule.forRoot()],
      providers: [ProductCompositionService],
    }).compileComponents();

    const translate = TestBed.inject(TranslateService);
    translate.setTranslation('en', {
      products: {
        unit: { PALETTE: 'Palette', CARTON: 'Carton', PAQUET: 'Packet', PACKET: 'Packet', PIECE: 'Piece' },
        unit_plural: { CARTON: 'cartons', PAQUET: 'packets', PACKET: 'packets', PIECE: 'pieces' },
        unit_config: {
          relation: '1 {{parent}} = {{factor}} {{child}}',
          conversion_unavailable: 'Conversion unavailable',
        },
        pyramid: { title: 'Stock hierarchy', hint: 'Configured packaging', base_total: 'Base stock' },
      },
    });
    translate.use('en').subscribe();
    fixture = TestBed.createComponent(StockPyramidComponent);
    component = fixture.componentInstance;
  });

  it('uses the configured multi-level graph and preserves relation targets', () => {
    component.product = {
      id: 'product-1',
      unit: 'PIECE',
      stockTotal: 2880,
      stockByUnit: {
        PIECE: { unit: 'PIECE', totalQuantity: 2880 },
        PAQUET: { unit: 'PAQUET', totalQuantity: 480 },
        CARTON: { unit: 'CARTON', totalQuantity: 20 },
        PALETTE: { unit: 'PALETTE', totalQuantity: 1 },
      },
      unitHierarchy: {
        baseUnit: 'PIECE',
        rules: [
          { fromUnit: 'PAQUET', toUnit: 'PIECE', factor: 6 },
          { fromUnit: 'PALETTE', toUnit: 'CARTON', factor: 20 },
          { fromUnit: 'CARTON', toUnit: 'PAQUET', factor: 24 },
        ],
        availableUnits: ['PIECE', 'PAQUET', 'CARTON', 'PALETTE'],
        salePrices: {},
        purchasePrices: {},
      },
    } as unknown as ProductSummary;
    fixture.detectChanges();

    expect(component.show()).toBeTrue();
    expect(component.levels().map((level) => level.unit)).toEqual(['PALETTE', 'CARTON', 'PACKET', 'PIECE']);
    expect(component.levels().slice(0, 3).map(({ factor, childUnit }) => [factor, childUnit])).toEqual([
      [20, 'CARTON'], [24, 'PACKET'], [6, 'PIECE'],
    ]);
    const text = fixture.nativeElement.textContent as string;
    expect(text).toContain('1 Palette = 20 cartons');
    expect(text).toContain('1 Carton = 24 packets');
    expect(text).toContain('1 Packet = 6 pieces');
  });

  it('does not invent a factor when packaging has no configured relation', () => {
    component.product = {
      id: 'product-2',
      unit: 'PIECE',
      stockByUnit: {
        PIECE: { unit: 'PIECE', totalQuantity: 10 },
        CARTON: { unit: 'CARTON', totalQuantity: 2 },
      },
      unitHierarchy: { baseUnit: 'PIECE', rules: [], availableUnits: ['PIECE', 'CARTON'], salePrices: {}, purchasePrices: {} },
    } as unknown as ProductSummary;
    fixture.detectChanges();

    expect(component.levels()[0]).toEqual(jasmine.objectContaining({ unit: 'CARTON', factor: null, childUnit: null }));
    expect(fixture.nativeElement.textContent).toContain('Conversion unavailable');
  });
});
