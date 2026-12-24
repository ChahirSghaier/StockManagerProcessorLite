import { TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { of } from 'rxjs';
import { ThermalPrinterService } from '../../../core/services/thermal-printer/thermal-printer.service';
import { PrinterSettingsPage } from './printer-settings.page';

function createPage() {
  const printerSvc = {
    testPrinter: jasmine.createSpy('testPrinter').and.returnValue(of(true)),
  };

  TestBed.configureTestingModule({
    providers: [
      { provide: ThermalPrinterService, useValue: printerSvc },
      { provide: TranslateService, useValue: { instant: (key: string) => key } },
    ],
  });

  return {
    page: TestBed.runInInjectionContext(() => new PrinterSettingsPage()),
    printerSvc,
  };
}

describe('PrinterSettingsPage (L-B R-36)', () => {
  beforeEach(() => TestBed.resetTestingModule());

  it('shows an explicit message when testing without a host and does not probe the printer (R-36)', () => {
    const { page, printerSvc } = createPage();
    page.printerConfig.host = '  ';

    page.testPrinter();

    expect(page.printerError()).toBe('settings.printer_host_required');
    expect(printerSvc.testPrinter).not.toHaveBeenCalled();
  });

  it('clears the error and probes the printer when a host is set (R-36)', () => {
    const { page, printerSvc } = createPage();
    page.printerConfig.host = '192.168.1.50';

    page.testPrinter();

    expect(page.printerError()).toBeNull();
    expect(printerSvc.testPrinter).toHaveBeenCalledWith(jasmine.objectContaining({ host: '192.168.1.50' }));
  });

  it('marks the printer as failed when the probe rejects (R-36)', () => {
    const { page, printerSvc } = createPage();
    page.printerConfig.host = '192.168.1.50';
    printerSvc.testPrinter.and.returnValue(of(false));

    page.testPrinter();

    expect(page.printerStatus()).toBe('fail');
    expect(page.isTesting()).toBeFalse();
  });
});
