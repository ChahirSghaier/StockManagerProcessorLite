import { TestBed } from '@angular/core/testing';
import { firstValueFrom } from 'rxjs';
import { StockInfoRepository } from './stock-info.repository';

describe('StockInfoRepository', () => {
  let repo: StockInfoRepository;

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [StockInfoRepository],
    });
    repo = TestBed.inject(StockInfoRepository);
  });

  it('returns no product analytics while the backend projection is deferred', async () => {
    await expectAsync(firstValueFrom(repo.getProducts())).toBeResolvedTo([]);
  });
});
