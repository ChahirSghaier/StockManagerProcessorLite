import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';
import { AdminBackupPage } from './admin-backup.page';

class FakeLoader implements TranslateLoader {
  getTranslation() {
    return of({});
  }
}

describe('AdminBackupPage', () => {
  let fixture: ComponentFixture<AdminBackupPage>;
  let component: AdminBackupPage;
  let electronApi: jasmine.SpyObj<ElectronApi>;
  let originalElectronApi: ElectronApi | undefined;

  beforeEach(async () => {
    originalElectronApi = window.electronAPI;
    electronApi = jasmine.createSpyObj<ElectronApi>('ElectronApi', [
      'createBackup',
      'listBackups',
      'restoreBackup',
      'openBackupFolder',
    ]);

    await TestBed.configureTestingModule({
      imports: [
        AdminBackupPage,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: FakeLoader } }),
      ],
    }).compileComponents();
  });

  afterEach(() => {
    window.electronAPI = originalElectronApi;
  });

  async function createPage(apiAvailable = true): Promise<void> {
    window.electronAPI = apiAvailable ? electronApi : undefined;
    fixture = TestBed.createComponent(AdminBackupPage);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }

  it('explains that backup actions require the desktop application when Electron is unavailable', async () => {
    await createPage(false);

    expect(component.electronAvailable).toBeFalse();
    expect(component.loading()).toBeFalse();
    expect(fixture.nativeElement.querySelector('.info-banner').textContent).toContain('admin.backup.electron_required');
    expect(fixture.nativeElement.querySelector('.smp-action-primary').disabled).toBeTrue();
  });

  it('loads and displays existing backup entries', async () => {
    electronApi.listBackups.and.returnValue(Promise.resolve([{
      name: 'SMP_Backup_2026-10-24',
      path: 'C:\\backups\\SMP_Backup_2026-10-24',
      date: '2026-10-24',
      files: [{ name: 'smplite.db', size: 1024, mtime: '2026-10-24T10:00:00.000Z' }],
    }]));

    await createPage();

    expect(electronApi.listBackups).toHaveBeenCalledTimes(1);
    expect(component.backups().length).toBe(1);
    expect(fixture.nativeElement.textContent).toContain('smplite.db');
  });

  it('creates a backup and refreshes the displayed list', async () => {
    electronApi.listBackups.and.returnValues(
      Promise.resolve([]),
      Promise.resolve([{
        name: 'SMP_Backup_2026-10-24',
        path: 'C:\\backups\\SMP_Backup_2026-10-24',
        date: '2026-10-24',
        files: [{ name: 'smplite.db', size: 1024, mtime: '2026-10-24T10:00:00.000Z' }],
      }]),
    );
    electronApi.createBackup.and.returnValue(Promise.resolve({ ok: true, created: true, files: ['smplite.db'] }));
    await createPage();

    await component.createBackup();
    fixture.detectChanges();

    expect(electronApi.createBackup).toHaveBeenCalledTimes(1);
    expect(electronApi.listBackups).toHaveBeenCalledTimes(2);
    expect(component.successMessage()).toContain('admin.backup.messages.created');
    expect(component.backups().length).toBe(1);
  });

  it('surfaces an unsuccessful backup response', async () => {
    electronApi.listBackups.and.returnValue(Promise.resolve([]));
    electronApi.createBackup.and.returnValue(Promise.resolve({ ok: false, created: false, error: 'Database files are unavailable' }));
    await createPage();

    await component.createBackup();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Database files are unavailable');
  });

  it('shows the created backup and restart error when the backend fails to restart afterward', async () => {
    electronApi.listBackups.and.returnValues(
      Promise.resolve([]),
      Promise.resolve([{
        name: 'SMP_Backup_2026-10-24',
        path: 'C:\\backups\\SMP_Backup_2026-10-24',
        date: '2026-10-24',
        files: [{ name: 'smplite.db', size: 1024, mtime: '2026-10-24T10:00:00.000Z' }],
      }]),
    );
    electronApi.createBackup.and.returnValue(Promise.resolve({
      ok: false,
      created: true,
      files: ['smplite.db'],
      error: 'Backend restart failed',
    }));
    await createPage();

    await component.createBackup();
    fixture.detectChanges();

    expect(component.successMessage()).toContain('smplite.db');
    expect(component.errorMessage()).toBe('Backend restart failed');
    expect(component.backups().length).toBe(1);
  });

  it('does not claim a backup was created when copy integrity fails', async () => {
    electronApi.listBackups.and.returnValue(Promise.resolve([]));
    electronApi.createBackup.and.returnValue(Promise.resolve({
      ok: false,
      created: false,
      files: ['smplite.db'],
      error: 'Backup integrity check failed: smplite.db',
    }));
    await createPage();

    await component.createBackup();
    fixture.detectChanges();

    expect(component.successMessage()).toBeNull();
    expect(component.errorMessage()).toBe('Backup integrity check failed: smplite.db');
  });

  it('surfaces backup listing failures instead of silently showing an empty list', async () => {
    electronApi.listBackups.and.returnValue(Promise.reject(new Error('Backup directory is not readable')));

    await createPage();

    expect(component.errorMessage()).toBe('Backup directory is not readable');
    fixture.detectChanges();
    expect(fixture.nativeElement.querySelector('.error-banner')?.textContent).toContain('Backup directory is not readable');
    expect(fixture.nativeElement.querySelector('.empty-text')).toBeNull();
  });

  it('reports a failed folder-open request', async () => {
    electronApi.listBackups.and.returnValue(Promise.resolve([]));
    electronApi.openBackupFolder.and.returnValue(Promise.resolve({ ok: false, error: 'Folder is unavailable' }));
    await createPage();

    await component.openBackupFolder();
    fixture.detectChanges();

    expect(component.errorMessage()).toBe('Folder is unavailable');
  });

  it('does not restore a backup unless the user confirms', async () => {
    electronApi.listBackups.and.returnValue(Promise.resolve([]));
    spyOn(window, 'confirm').and.returnValue(false);
    await createPage();

    await component.restore('C:\\backups\\SMP_Backup_2026-10-24');

    expect(electronApi.restoreBackup).not.toHaveBeenCalled();
  });
});
