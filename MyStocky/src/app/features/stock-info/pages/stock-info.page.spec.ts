import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { of } from 'rxjs';
import { provideHttpClient } from '@angular/common/http';
import { RouterTestingModule } from '@angular/router/testing';
import { TranslateModule, TranslateLoader } from '@ngx-translate/core';
import { StockInfoPage } from './stock-info.page';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { StockInfoRepository } from '../data/stock-info.repository';
import { StockProduct } from '../models/stock-info.model';

class FakeLoader implements TranslateLoader {
  getTranslation(_lang: string) { return of({}); }
}

const BASE_PRODUCT: StockProduct = {
  id: 'prod-001', name: 'Test Product', sku: 'SKU-TEST', category: 'Test',
  image: 'test.svg', stockLevel: 72, threshold: 30, status: 'active',
  totalRevenue: 10000, agentQuota: 50,
  salesByChannel: [
    { label: 'A', value: 42, color: '#2E6FC4' }, { label: 'B', value: 28, color: '#4BC760' },
    { label: 'C', value: 18, color: '#F9A825' }, { label: 'D', value: 12, color: '#E0E0E0' },
  ],
  monthlySales: [1000, 2000, 1500],
  returnsByReason: [{ label: 'Taille', count: 5 }, { label: 'Défaut', count: 3 }],
};

const ALERT_PRODUCT: StockProduct = {
  ...BASE_PRODUCT, id: 'prod-002', stockLevel: 28, threshold: 30, status: 'alert',
};

function mockAuthSession(role: 'ADMIN' | 'AGENT') {
  return {
    role: signal(role).asReadonly(),
    gender: signal<string | null>(null).asReadonly(),
    user: signal(null).asReadonly(),
    token: signal(null).asReadonly(),
    isAuthenticated: signal(true).asReadonly(),
    save: jasmine.createSpy('save'),
    clear: jasmine.createSpy('clear'),
  };
}

function mockRepo() {
  const r = jasmine.createSpyObj('StockInfoRepository', ['getProducts']);
  return r;
}

function createModule(role: 'ADMIN' | 'AGENT', repo: jasmine.SpyObj<StockInfoRepository>) {
  TestBed.configureTestingModule({
    imports: [
      StockInfoPage,
      RouterTestingModule.withRoutes([]),
      TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
    ],
    providers: [
      provideHttpClient(),
      { provide: AuthSessionService, useValue: mockAuthSession(role) },
      { provide: StockInfoRepository, useValue: repo },
    ],
  });
  return TestBed.createComponent(StockInfoPage);
}

describe('StockInfoPage', () => {
  describe('Admin role', () => {
    let component: StockInfoPage;
    let repoSpy: jasmine.SpyObj<StockInfoRepository>;

    beforeEach(() => {
      repoSpy = mockRepo();
      repoSpy.getProducts.and.returnValue(of([BASE_PRODUCT, ALERT_PRODUCT]));
      const fixture = createModule('ADMIN', repoSpy);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('should create', () => expect(component).toBeTruthy());
    it('isAdmin should be true for ADMIN role', () => expect(component.isAdmin()).toBeTrue());
    it('products should contain all items', () => expect(component.store.products().length).toBe(2));
    it('kpiList should contain 4 items', () => expect(component.kpiList().length).toBe(4));
  });

  describe('Agent role', () => {
    let component: StockInfoPage;
    let repoSpy: jasmine.SpyObj<StockInfoRepository>;

    beforeEach(() => {
      repoSpy = mockRepo();
      repoSpy.getProducts.and.returnValue(of([BASE_PRODUCT]));
      const fixture = createModule('AGENT', repoSpy);
      component = fixture.componentInstance;
      fixture.detectChanges();
    });

    it('isAdmin should be false for AGENT role', () => expect(component.isAdmin()).toBeFalse());
  });

  describe('Track function', () => {
    let component: StockInfoPage;

    beforeEach(() => {
      const r = mockRepo();
      r.getProducts.and.returnValue(of([BASE_PRODUCT]));
      component = createModule('ADMIN', r).componentInstance;
    });

    it('trackByIndex should return the index', () => {
      expect(component.trackByIndex(0)).toBe(0);
      expect(component.trackByIndex(5)).toBe(5);
    });
  });

  describe('SVG helpers', () => {
    let component: StockInfoPage;

    beforeEach(() => {
      const r = mockRepo();
      r.getProducts.and.returnValue(of([BASE_PRODUCT]));
      component = createModule('ADMIN', r).componentInstance;
    });

    describe('gaugeDash', () => {
      it('50% should split arc equally', () => {
        const [f, e] = component.gaugeDash(50).split(' ');
        const circ = 2 * Math.PI * 40;
        expect(parseFloat(f)).toBeCloseTo(circ * 0.5, 0);
        expect(parseFloat(e)).toBeCloseTo(circ * 0.5, 0);
      });
      it('100% should fill completely', () => {
        const [f] = component.gaugeDash(100).split(' ');
        expect(parseFloat(f)).toBeCloseTo(2 * Math.PI * 40, 0);
      });
      it('0% should have no fill', () => {
        const [f] = component.gaugeDash(0).split(' ');
        expect(parseFloat(f)).toBeCloseTo(0, 0);
      });
    });

    describe('gaugeNeedleX/Y', () => {
      const r = 36;
      it('needle at 100% x=50', () => expect(component.gaugeNeedleX(100)).toBeCloseTo(50 + r * Math.cos(Math.PI / 2), 0));
      it('needle at 0% x=50', () => expect(component.gaugeNeedleX(0)).toBeCloseTo(50 + r * Math.cos(-Math.PI / 2), 0));
      it('needle at 100% y=86', () => expect(component.gaugeNeedleY(100)).toBeCloseTo(50 + r * Math.sin(Math.PI / 2), 0));
      it('needle at 0% y=14', () => expect(component.gaugeNeedleY(0)).toBeCloseTo(50 + r * Math.sin(-Math.PI / 2), 0));
      it('needle at 50% is at center-right', () => {
        expect(component.gaugeNeedleX(50)).toBeCloseTo(50 + r * Math.cos(0), 0);
        expect(component.gaugeNeedleY(50)).toBeCloseTo(50 + r * Math.sin(0), 0);
      });
    });

    describe('gaugeThreshold', () => {
      it('should position at 30% on arc', () => {
        const angle = (30 / 100) * 180 - 90;
        const r = 40;
        expect(component.gaugeThresholdX(30)).toBeCloseTo(50 + r * Math.cos((angle * Math.PI) / 180), 1);
        expect(component.gaugeThresholdY(30)).toBeCloseTo(50 + r * Math.sin((angle * Math.PI) / 180), 1);
      });
    });

    describe('donutSegments', () => {
      it('should return 4 segments', () => expect(component.donutSegments(BASE_PRODUCT).length).toBe(4));
      it('first segment length proportional to value', () => {
        const segs = component.donutSegments(BASE_PRODUCT);
        const circ = 2 * Math.PI * 32;
        expect(segs[0].length).toBeCloseTo((42 / 100) * circ, 0);
      });
    });

    describe('trendLine', () => {
      it('3 path commands for 3 values', () => {
        const parts = component.trendLine(BASE_PRODUCT.monthlySales).split(' ').filter(p => p === 'M' || p === 'L');
        expect(parts.length).toBe(3);
      });
      it('x from 0 to 200', () => {
        const parts = component.trendLine(BASE_PRODUCT.monthlySales).split(' ');
        // format: "M x1 y1 L x2 y2 L x3 y3"
        expect(parseFloat(parts[1])).toBeCloseTo(0, 0);
        expect(parseFloat(parts[parts.length - 2])).toBeCloseTo(200, 0);
      });
      it('higher value = lower Y (inverted SVG)', () => {
        const parts = component.trendLine(BASE_PRODUCT.monthlySales).split(' ');
        const y1 = parseFloat(parts[2]);
        const y2 = parseFloat(parts[5]);
        expect(y1).toBeGreaterThan(y2);
      });
    });

    describe('trendArea', () => {
      it('closed path M...Z', () => {
        const d = component.trendArea(BASE_PRODUCT.monthlySales);
        expect(d.startsWith('M ')).toBeTrue();
        expect(d.endsWith(' Z')).toBeTrue();
      });
      it('includes baseline', () => {
        const d = component.trendArea(BASE_PRODUCT.monthlySales);
        expect(d).toContain('M 0 50');
        expect(d).toContain('200 50 Z');
      });
    });

    describe('trendPoints', () => {
      it('correct count', () => expect(component.trendPoints(BASE_PRODUCT.monthlySales).length).toBe(3));
      it('numeric cx,cy', () => component.trendPoints(BASE_PRODUCT.monthlySales).forEach(pt => {
        expect(typeof pt.cx).toBe('number');
        expect(typeof pt.cy).toBe('number');
      }));
    });

    describe('trendDotted', () => {
      it('2 coordinate pairs', () => expect(component.trendDotted(BASE_PRODUCT.monthlySales).trim().split(/\s+/).length).toBe(2));
      it('x from 0 to 200', () => {
        const ps = component.trendDotted(BASE_PRODUCT.monthlySales).trim().split(/\s+/);
        // format: "Mx1,y1 x2,y2" (first has M prefix)
        expect(parseFloat(ps[0].replace('M', '').split(',')[0])).toBeCloseTo(0, 0);
        expect(parseFloat(ps[1].split(',')[0])).toBeCloseTo(200, 0);
      });
    });

    describe('barData', () => {
      it('bar per reason', () => expect(component.barData(BASE_PRODUCT).length).toBe(2));
      it('label is taken from returnsByReason', () => component.barData(BASE_PRODUCT).forEach(b => expect(b.label.length).toBeGreaterThan(0)));
      it('bigger count = taller bar', () => {
        const bars = component.barData({ ...BASE_PRODUCT, returnsByReason: [{ label: 'X', count: 10 }, { label: 'Y', count: 5 }] });
        expect(bars[0].h).toBeGreaterThan(bars[1].h);
      });
      it('max count maps to height 80', () => {
        const bars = component.barData({ ...BASE_PRODUCT, returnsByReason: [{ label: 'P', count: 8 }, { label: 'Q', count: 2 }] });
        expect(bars[0].h).toBe(80);
      });
    });
  });
});
