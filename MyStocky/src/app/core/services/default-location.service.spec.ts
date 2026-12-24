import { HttpErrorResponse } from '@angular/common/http';
import { WritableSignal, signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AuthSessionService } from './auth-session.service';
import { StockQueryService } from '../../features/stock/services/stock-query.service';
import { DefaultLocationService } from './default-location.service';

describe('DefaultLocationService', () => {
  let service: DefaultLocationService;
  let stockQuery: jasmine.SpyObj<StockQueryService>;
  let authenticated: WritableSignal<boolean>;
  let role: WritableSignal<'ADMIN' | 'AGENT' | null>;

  beforeEach(() => {
    TestBed.resetTestingModule();
    authenticated = signal(true);
    role = signal<'ADMIN' | 'AGENT' | null>('ADMIN');
    stockQuery = jasmine.createSpyObj<StockQueryService>('StockQueryService', ['getDefaultLocation']);
    stockQuery.getDefaultLocation.and.returnValue(of({
      code: 'STORE-STOCK',
      label: 'Stock',
      type: 'CUSTOM',
      displayOrder: 0,
    }));

    TestBed.configureTestingModule({
      providers: [
        DefaultLocationService,
        { provide: AuthSessionService, useValue: { isAuthenticated: authenticated.asReadonly(), role: role.asReadonly() } },
        { provide: StockQueryService, useValue: stockQuery },
      ],
    });

    service = TestBed.inject(DefaultLocationService);
    TestBed.flushEffects();
  });

  it('marks an existing default location as configured', () => {
    expect(service.status()).toBe('configured');
    expect(service.defaultCode).toBe('STORE-STOCK');
  });

  it('treats only the backend no-default 400 as missing configuration', () => {
    stockQuery.getDefaultLocation.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400,
      error: { message: 'Aucun emplacement de stock par défaut configuré. Veuillez créer une zone active.' },
    })));

    service.load();

    expect(service.status()).toBe('not-configured');
    expect(service.location()).toBeNull();
  });

  it('keeps server and network failures distinct from missing configuration', () => {
    stockQuery.getDefaultLocation.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 500,
      error: { message: 'Erreur interne du serveur' },
    })));

    service.load();

    expect(service.status()).toBe('error');
    expect(service.location()).toBeNull();
  });

  it('does not treat unrelated bad requests as a missing default', () => {
    stockQuery.getDefaultLocation.and.returnValue(throwError(() => new HttpErrorResponse({
      status: 400,
      error: { message: 'Paramètre ou header requis manquant' },
    })));

    service.load();

    expect(service.status()).toBe('error');
  });

  it('waits for authentication and reloads when the session becomes available', () => {
    stockQuery.getDefaultLocation.calls.reset();
    authenticated.set(false);
    role.set(null);
    TestBed.flushEffects();

    expect(stockQuery.getDefaultLocation).not.toHaveBeenCalled();
    expect(service.status()).toBe('loading');

    role.set('AGENT');
    authenticated.set(true);
    TestBed.flushEffects();

    expect(stockQuery.getDefaultLocation).toHaveBeenCalledOnceWith();
    expect(service.status()).toBe('configured');
  });
});
