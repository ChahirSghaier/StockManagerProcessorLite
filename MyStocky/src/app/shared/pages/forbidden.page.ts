import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-forbidden-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, TranslatePipe],
  template: `
    <div class="forbidden-page">
      <div class="forbidden-card">
        <div class="forbidden-icon">403</div>
        <h1>{{ 'common.forbidden_title' | translate }}</h1>
        <p>{{ 'common.forbidden_desc' | translate }}</p>
        <a class="smp-action-primary" routerLink="/app/dashboard">{{ 'common.back' | translate }}</a>
      </div>
    </div>
  `,
  styles: [`
    .forbidden-page {
      display: flex;
      align-items: center;
      justify-content: center;
      min-height: 60vh;
      padding: 2rem;
    }
    .forbidden-card {
      max-width: 420px;
      padding: 2.5rem;
      border: 1px solid var(--smp-border);
      border-radius: 20px;
      background: var(--smp-surface);
      text-align: center;
    }
    .forbidden-icon {
      font-size: 2.5rem;
      font-weight: 850;
      letter-spacing: .08em;
      color: var(--smp-danger, #c0392b);
      margin-bottom: .75rem;
    }
    h1 {
      margin: 0 0 .5rem;
      font-size: var(--smp-text-lg, 1.15rem);
    }
    p {
      margin: 0 0 1.5rem;
      color: var(--smp-muted);
    }
  `],
})
export class ForbiddenPage {}
