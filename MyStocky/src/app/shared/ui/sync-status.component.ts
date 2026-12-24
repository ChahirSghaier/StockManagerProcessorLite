import { ChangeDetectionStrategy, Component, inject } from '@angular/core';
import { BackendHealthService } from '../../core/services/backend-health.service';
import { QueueStatusService } from '../../features/admin/services/queue-status.service';

@Component({
  selector: 'app-sync-status',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    @if (isElectron()) {
      <span class="sync-badge" [class.online]="online()" [class.offline]="!online()" [class.has-pending]="pendingCount() > 0">
        @if (online()) {
          @if (pendingCount() > 0) {
            <span class="sync-dot pending" aria-hidden="true"></span>
            <span class="sync-label">{{ pendingCount() }}</span>
          } @else {
            <span class="sync-dot synced" aria-hidden="true"></span>
          }
        } @else {
          <span class="sync-dot disconnected" aria-hidden="true"></span>
          @if (pendingCount() > 0) {
            <span class="sync-label">{{ pendingCount() }}</span>
          }
        }
      </span>
    }
  `,
  styles: [`
    .sync-badge { display: inline-flex; align-items: center; gap: 5px; padding: 3px 8px; border-radius: 999px; font-size: 11px; font-weight: 700; line-height: 1; transition: background .2s, color .2s; }
    .sync-badge.online { background: rgba(76,175,80,.12); color: #66bb6a; }
    .sync-badge.offline { background: rgba(244,67,54,.12); color: #ef5350; }
    .sync-badge.has-pending { background: rgba(255,152,0,.15); color: #ffa726; }
    .sync-dot { width: 7px; height: 7px; border-radius: 50%; display: inline-block; }
    .sync-dot.synced { background: #66bb6a; }
    .sync-dot.pending { background: #ffa726; animation: sync-pulse 1.5s ease-in-out infinite; }
    .sync-dot.disconnected { background: #ef5350; }
    .sync-label { font-variant-numeric: tabular-nums; }
    @keyframes sync-pulse { 0%,100% { opacity: 1; } 50% { opacity: .4; } }
  `],
})
export class SyncStatusComponent {
  private readonly health = inject(BackendHealthService);
  private readonly queue = inject(QueueStatusService);

  readonly isElectron = () => !!(window as any).electronAPI;
  readonly online = this.health.isConnected;
  readonly pendingCount = () => this.queue.status().pending + this.queue.status().retrying;

  constructor() {
    this.queue.refreshStatus();
  }
}
