import { CommonModule, DatePipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, inject, signal } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { ErrorStateComponent } from '../../../shared/ui/error-state.component';

@Component({
  selector: 'app-admin-diagnostic',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, PageHeaderComponent, ErrorStateComponent, TranslatePipe, DatePipe, RouterLink],
  template: `
    <app-page-header
      title="Diagnostic"
      subtitle="System Information"
      description="Gather system information for support and troubleshooting."
    >
      <button type="button" class="smp-action-primary" (click)="refresh()" [disabled]="loading()">
        {{ loading() ? 'Refreshing...' : 'Refresh' }}
      </button>
    </app-page-header>

    <ng-container *ngIf="error() as msg">
      <app-error-state title="Diagnostic failed" [description]="msg" retryLabel="Retry" (retry)="refresh()" />
    </ng-container>

    <ng-container *ngIf="report() as r">
      <!-- Version -->
      <section class="smp-card">
        <h3>Versions</h3>
        <div class="grid-2">
          <div class="metric"><span class="label">Application</span><span class="value">{{ r.version.app }}</span></div>
          <div class="metric"><span class="label">Electron</span><span class="value">{{ r.version.electron }}</span></div>
          <div class="metric"><span class="label">Node.js</span><span class="value">{{ r.version.node }}</span></div>
          <div class="metric"><span class="label">Chrome</span><span class="value">{{ r.version.chrome }}</span></div>
        </div>
      </section>

      <!-- Platform -->
      <section class="smp-card">
        <h3>Platform</h3>
        <div class="grid-2">
          <div class="metric"><span class="label">OS</span><span class="value">{{ r.platform.os }} {{ r.platform.release }}</span></div>
          <div class="metric"><span class="label">Architecture</span><span class="value">{{ r.platform.arch }}</span></div>
          <div class="metric"><span class="label">Hostname</span><span class="value">{{ r.platform.hostname }}</span></div>
          <div class="metric"><span class="label">System Uptime</span><span class="value">{{ formatUptime(r.uptime.system) }}</span></div>
        </div>
      </section>

      <!-- Memory -->
      <section class="smp-card">
        <h3>Memory</h3>
        <div class="grid-2">
          <div class="metric"><span class="label">Total RAM</span><span class="value">{{ formatBytes(r.memory.total) }}</span></div>
          <div class="metric"><span class="label">Free RAM</span><span class="value">{{ formatBytes(r.memory.free) }}</span></div>
          <div class="metric"><span class="label">Usage</span><span class="value" [class.text-warning]="r.memory.usage > 80">{{ r.memory.usage }}%</span></div>
        </div>
      </section>

      <!-- Backend -->
      <section class="smp-card">
        <h3>Backend</h3>
        <div class="grid-2">
          <div class="metric"><span class="label">Port</span><span class="value">{{ r.backend.port }}</span></div>
          <div class="metric">
            <span class="label">Status</span>
            <span class="value">
              <span class="badge" [class.status-ok]="r.backend.ready" [class.status-ko]="!r.backend.ready">
                {{ r.backend.ready ? 'Ready' : r.backend.phase }}
              </span>
            </span>
          </div>
        </div>
      </section>

      <!-- Queue -->
      <section class="smp-card">
        <h3>Offline Queue</h3>
        <div class="grid-3">
          <div class="metric"><span class="label">Pending</span><span class="value" [class.text-warning]="r.queue.pending > 0">{{ r.queue.pending }}</span></div>
          <div class="metric"><span class="label">Retrying</span><span class="value" [class.text-warning]="r.queue.retrying > 0">{{ r.queue.retrying }}</span></div>
          <div class="metric"><span class="label">Poisoned</span><span class="value" [class.text-danger]="r.queue.poisoned > 0">{{ r.queue.poisoned }}</span></div>
          <div class="metric"><span class="label">Archived</span><span class="value">{{ r.queue.archived }}</span></div>
          <div class="metric"><span class="label">Avg Retries</span><span class="value">{{ r.queue.avgRetryCount }}</span></div>
          <div class="metric"><span class="label">Oldest Entry</span><span class="value">{{ r.queue.oldestAgeSec > 0 ? formatAge(r.queue.oldestAgeSec) : 'N/A' }}</span></div>
        </div>
        <div class="row-links" *ngIf="r.queue.total > 0">
          <a routerLink="/app/admin/queue" class="inline-link">View queue details →</a>
        </div>
      </section>

      <!-- Database -->
      <section class="smp-card">
        <h3>Database</h3>
        <div *ngFor="let f of r.database.files; trackBy: trackByPath">
          <div class="metric">
            <span class="label">{{ f.name }}</span>
            <span class="value">{{ formatBytes(f.size) }} — {{ f.mtime | date:'short' }}</span>
          </div>
        </div>
        <p class="empty-text" *ngIf="r.database.files.length === 0">No database files found</p>
        <div class="metric" style="margin-top:8px">
          <span class="label">Backups available</span>
          <span class="value">{{ r.database.backupCount }}</span>
        </div>
      </section>

      <!-- Logs -->
      <section class="smp-card">
        <h3>Electron Log</h3>
        <div class="metric">
          <span class="label">Size</span>
          <span class="value">{{ formatBytes(r.electronLog.size) }}</span>
        </div>
        <div class="metric">
          <span class="label">Path</span>
          <span class="value mono">{{ r.electronLog.path }}</span>
        </div>
      </section>

      <!-- User Data -->
      <section class="smp-card">
        <h3>User Data</h3>
        <div class="metric">
          <span class="label">Path</span>
          <span class="value mono">{{ r.userData }}</span>
        </div>
      </section>
  `,
  styles: [`
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; }
    .grid-3 { display: grid; grid-template-columns: 1fr 1fr 1fr; gap: 12px; }
    .smp-card h3 { font-size:.9rem; margin:0 0 12px; text-transform:uppercase; letter-spacing:.3px; color:var(--smp-text-muted,#999); }
    .metric { display:flex; justify-content:space-between; align-items:center; padding:6px 0; border-bottom:1px solid var(--smp-border,#2a2a2a); }
    .metric:last-child { border-bottom:none; }
    .label { font-size:.82rem; color:var(--smp-text-muted,#999); }
    .value { font-family:'Courier New',monospace; font-weight:700; }
    .value.mono { font-size:.78rem; word-break:break-all; }
    .badge { display:inline-block; padding:2px 8px; border-radius:8px; font-size:11px; font-weight:600; }
    .status-ok { background:#1a3a1a; color:#66bb6a; }
    .status-ko { background:#3a1a1a; color:#ef5350; }
    .text-warning { color:#ffa726; }
    .text-danger { color:#ef5350; }
    .empty-text { color:var(--smp-text-muted,#999); font-size:.82rem; }
    .row-links { margin-top:8px; }
    .inline-link { font-size:.82rem; font-weight:700; color:var(--smp-primary); text-decoration:none; }
    .inline-link:hover { text-decoration:underline; }
    @media(max-width:700px){ .grid-2, .grid-3 { grid-template-columns:1fr; } }
  `],
})
export class AdminDiagnosticPage {
  private readonly api = () => (window as any).electronAPI as ElectronApi | null;

  readonly report = signal<DiagnosticReport | null>(null);
  readonly error = signal<string | null>(null);
  readonly loading = signal(false);

  constructor() {
    this.refresh();
  }

  async refresh(): Promise<void> {
    const api = this.api();
    if (!api) { this.error.set('Electron API not available'); return; }
    this.loading.set(true);
    this.error.set(null);
    try {
      const r = await api.getDiagnosticReport();
      this.report.set(r);
    } catch (e: unknown) {
      this.error.set(e instanceof Error ? e.message : 'Failed to load diagnostic');
    } finally {
      this.loading.set(false);
    }
  }

  formatBytes(bytes: number): string {
    if (bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(1)) + ' ' + sizes[i];
  }

  formatUptime(sec: number): string {
    const d = Math.floor(sec / 86400);
    const h = Math.floor((sec % 86400) / 3600);
    const m = Math.floor((sec % 3600) / 60);
    return d > 0 ? `${d}d ${h}h` : `${h}h ${m}m`;
  }

  formatAge(sec: number): string {
    if (sec < 60) return `${sec}s`;
    const m = Math.floor(sec / 60);
    if (m < 60) return `${m}m`;
    return `${Math.floor(m / 60)}h ${m % 60}m`;
  }

  trackByPath(_: number, item: { path: string }): string {
    return item.path;
  }
}
