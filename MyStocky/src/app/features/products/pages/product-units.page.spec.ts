import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { TranslateService } from '@ngx-translate/core';
import { ActivatedRoute, Router } from '@angular/router';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { ProductRepository } from '../data/product.repository';
import { ProductImageService } from '../services/product-image.service';
import { ProductUnitsPage } from './product-units.page';

function createPage(sessionRole: 'ADMIN' | 'AGENT' | null = 'ADMIN') {
  TestBed.configureTestingModule({
    providers: [
      {
        provide: ActivatedRoute,
        useValue: { snapshot: { paramMap: { get: () => 'p-1' } } },
      },
      { provide: Router, useValue: { navigate: jasmine.createSpy('navigate') } },
      { provide: ProductRepository, useValue: { getById: jasmine.createSpy('getById') } },
      { provide: ProductImageService, useValue: {} },
      { provide: AuthSessionService, useValue: { role: signal(sessionRole) } },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });

  const page: ProductUnitsPage = TestBed.runInInjectionContext(() => new ProductUnitsPage());
  return { page };
}

describe('ProductUnitsPage (F R-33)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('offers unit configuration only to the ADMIN role', () => {
    const { page } = createPage('ADMIN');
    expect(page.isAdmin()).toBeTrue();
  });

  it('denies unit configuration to AGENT (F R-33 D1)', () => {
    const { page } = createPage('AGENT');
    expect(page.isAdmin()).toBeFalse();
  });

  it('treats a null role as not authorized, never defaulting to ADMIN (F R-48 D4)', () => {
    const { page } = createPage(null);
    expect(page.isAdmin()).toBeFalse();
  });
});