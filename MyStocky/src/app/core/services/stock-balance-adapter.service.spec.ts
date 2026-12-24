import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { StockBalanceAdapterService } from './stock-balance-adapter.service';
import { StockBalanceService } from '../../features/stock/services/stock-balance.service';
import { StockQueryService } from '../../features/stock/services/stock-query.service';
import { StockBalancePerLocation } from '../../features/stock/models/stock-balance.model';
import { StockLocationSummary } from '../../features/stock/models/stock.model';

describe('StockBalanceAdapterService', () => {
  let service: StockBalanceAdapterService;

  function mockRepos(balance: StockBalancePerLocation[] | null, config: StockLocationSummary[]) {
    TestBed.configureTestingModule({
      providers: [
        StockBalanceAdapterService,
        {
          provide: StockBalanceService,
          useValue: {
            getPerLocationSummary: () =>
              balance !== null ? of(balance) : throwError(() => new Error('balance down')),
          },
        },
        {
          provide: StockQueryService,
          useValue: {
            listActiveLocations: () => of(config),
          },
        },
      ],
    });
    service = TestBed.inject(StockBalanceAdapterService);
  }

  it('should merge StockBalance quantities into configured locations', (done) => {
    const balance: StockBalancePerLocation[] = [
      { locationCode: 'A', totalQuantity: 100, productCount: 5, lastMovement: null },
      { locationCode: 'B', totalQuantity: 200, productCount: 3, lastMovement: null },
    ];
    const config: StockLocationSummary[] = [
      { code: 'A', label: 'Zone A', productCount: 0, movementCount: 10, configured: true, active: true, type: 'STORE', totalQuantity: 0, displayOrder: 0, childrenCount: 0 },
      { code: 'C', label: 'Zone C', productCount: 0, movementCount: 5, configured: true, active: true, type: 'RAYON', totalQuantity: 50, displayOrder: 0, childrenCount: 0 },
    ];
    mockRepos(balance, config);

    service.getLocationSummary().subscribe((result) => {
      expect(result.length).toBe(3);
      const locA = result.find((l) => l.code === 'A')!;
      expect(locA.totalQuantity).toBe(100);   // from balance
      expect(locA.productCount).toBe(5);       // from balance
      expect(locA.movementCount).toBe(10);     // from config
      expect(locA.configured).toBeTrue();
      expect(locA.label).toBe('Zone A');

      const locC = result.find((l) => l.code === 'C')!;
      expect(locC.totalQuantity).toBe(50);     // from config (no balance)
      expect(locC.productCount).toBe(0);

      const locB = result.find((l) => l.code === 'B')!;
      expect(locB.totalQuantity).toBe(200);    // from balance (no config)
      expect(locB.productCount).toBe(3);
      expect(locB.configured).toBeFalse();
      expect(locB.active).toBeTrue();
      done();
    });
  });

  it('should fall back to StockInfo when StockBalance fails', (done) => {
    const config: StockLocationSummary[] = [
      { code: 'A', label: 'Legacy', productCount: 0, movementCount: 0, configured: true, active: true, totalQuantity: 999, displayOrder: 0, childrenCount: 0 },
    ];
    mockRepos(null, config);

    service.getLocationSummary().subscribe((result) => {
      expect(result.length).toBe(1);
      expect(result[0].totalQuantity).toBe(999);
      expect(result[0].label).toBe('Legacy');
      done();
    });
  });

  it('should return empty when both sources fail', (done) => {
    TestBed.configureTestingModule({
      providers: [
        StockBalanceAdapterService,
        {
          provide: StockBalanceService,
          useValue: {
            getPerLocationSummary: () => throwError(() => new Error('balance down')),
          },
        },
        {
          provide: StockQueryService,
          useValue: {
            listActiveLocations: () => throwError(() => new Error('config down')),
          },
        },
      ],
    });
    service = TestBed.inject(StockBalanceAdapterService);

    service.getLocationSummary().subscribe((result) => {
      expect(result).toEqual([]);
      done();
    });
  });
});
