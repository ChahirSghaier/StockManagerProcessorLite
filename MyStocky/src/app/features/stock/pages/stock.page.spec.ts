import { signal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { TranslateModule } from '@ngx-translate/core';
import { AuthSessionService } from '../../../core/services/auth-session.service';
import { StockPage } from './stock.page';

async function renderStockPage(role: 'ADMIN' | 'AGENT') {
  TestBed.configureTestingModule({
    imports: [StockPage, TranslateModule.forRoot()],
    providers: [
      provideRouter([]),
      { provide: AuthSessionService, useValue: { role: signal(role) } },
    ],
  });
  await TestBed.compileComponents();
  const fixture = TestBed.createComponent(StockPage);
  fixture.detectChanges();
  return fixture;
}

describe('StockPage navigation', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('renders the stock destinations in a responsive navigation grid', async () => {
    const fixture = await renderStockPage('ADMIN');
    const host = fixture.nativeElement as HTMLElement;

    expect(host.querySelectorAll('.stock-card').length).toBe(4);
    expect(host.querySelector('.stock-cards')?.tagName.toLowerCase()).toBe('nav');
    expect(host.querySelector('[data-tone="dashboard"]')?.getAttribute('href')).toContain('/app/stock/dashboard');
    expect(host.querySelector('[data-tone="overview"]')?.getAttribute('href')).toContain('/app/stock-info');
    fixture.destroy();
  });

  it('sends Admins to location management and Agents to the hierarchy view', async () => {
    const adminFixture = await renderStockPage('ADMIN');
    expect((adminFixture.nativeElement as HTMLElement).querySelector('[data-tone="locations"]')?.getAttribute('href'))
      .toContain('/app/stock/locations');
    adminFixture.destroy();

    TestBed.resetTestingModule();
    const agentFixture = await renderStockPage('AGENT');
    expect((agentFixture.nativeElement as HTMLElement).querySelector('[data-tone="locations"]')?.getAttribute('href'))
      .toContain('/app/stock/organization');
    agentFixture.destroy();
  });
});
