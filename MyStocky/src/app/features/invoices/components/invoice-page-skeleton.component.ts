import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';

@Component({
  selector: 'app-invoice-page-skeleton',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule],
  template: `
    <article class="invoice-skeleton" aria-hidden="true">
      <section class="smp-card hero-skeleton">
        <div class="hero-text">
          <span class="smp-skeleton pill"></span>
          <span class="smp-skeleton title"></span>
          <span class="smp-skeleton desc"></span>
        </div>
        <div class="hero-badge-skeleton">
          <span class="smp-skeleton badge-line"></span>
          <span class="smp-skeleton badge-line w-60"></span>
        </div>
      </section>

      <section class="steps-skeleton">
        <div *ngFor="let _ of [1,2,3]; trackBy: trackByIndex" class="step-skeleton">
          <span class="smp-skeleton step-circle"></span>
          <span class="smp-skeleton step-label w-60"></span>
          <span class="smp-skeleton step-desc w-40"></span>
        </div>
      </section>

      <section class="workspace-skeleton">
        <div class="lines-panel-skeleton">
          <div class="meta-row-skeleton">
            <div *ngFor="let _ of [1,2,3,4]; trackBy: trackByIndex" class="meta-field-skeleton">
              <span class="smp-skeleton meta-label w-50"></span>
              <span class="smp-skeleton meta-value"></span>
            </div>
          </div>
          <div class="line-skeleton" *ngFor="let _ of [1,2,3]; trackBy: trackByIndex">
            <span class="smp-skeleton line-designation"></span>
            <div class="line-details">
              <span class="smp-skeleton line-qty w-20"></span>
              <span class="smp-skeleton line-price w-30"></span>
              <span class="smp-skeleton line-total w-15"></span>
            </div>
          </div>
        </div>
        <div class="payment-panel-skeleton">
          <span class="smp-skeleton pay-pill w-40"></span>
          <span class="smp-skeleton pay-total"></span>
          <span class="smp-skeleton pay-label w-50"></span>
          <div class="pay-modes-skeleton">
            <span class="smp-skeleton pay-mode" *ngFor="let _ of [1,2]; trackBy: trackByIndex"></span>
          </div>
          <span class="smp-skeleton pay-input"></span>
          <span class="smp-skeleton pay-btn w-75"></span>
        </div>
      </section>
    </article>
  `,
  styles: [`
    .invoice-skeleton{display:grid;gap:var(--smp-space-5);width:100%}
    .hero-skeleton{display:flex;justify-content:space-between;gap:var(--smp-space-4);padding:var(--smp-space-6);align-items:center}
    .hero-text,.hero-badge-skeleton{display:grid;gap:var(--smp-space-2)}
    .hero-badge-skeleton{text-align:end;align-items:end}
    .smp-skeleton{display:block;height:14px;border-radius:var(--smp-radius,6px);background:linear-gradient(90deg,var(--smp-border-soft,#F1F5F9) 25%,var(--smp-border,#E2E8F0) 50%,var(--smp-border-soft,#F1F5F9) 75%);background-size:200% 100%;animation:shimmer 1.5s ease-in-out infinite}
    @keyframes shimmer{0%{background-position:200% 0}100%{background-position:-200% 0}}
    @media(prefers-reduced-motion:reduce){.smp-skeleton{animation:none;background:var(--smp-border,#E2E8F0)}}
    .pill{width:80px;height:22px;border-radius:999px}
    .title{width:260px;height:24px;margin-top:6px}
    .desc{width:320px}
    .badge-line{width:120px;height:16px}.w-60{width:60%}.w-50{width:50%}.w-40{width:40%}.w-30{width:30%}.w-20{width:20%}.w-15{width:15%}.w-75{width:75%}
    .steps-skeleton{display:flex;gap:var(--smp-space-4)}
    .step-skeleton{display:flex;gap:var(--smp-space-2);align-items:center;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:16px;flex:1;flex-wrap:wrap}
    .step-circle{width:28px;height:28px;border-radius:50%;flex-shrink:0}
    .step-label{height:16px}.step-desc{height:12px}
    .workspace-skeleton{display:grid;grid-template-columns:minmax(0,2.25fr) minmax(350px,.95fr);gap:22px;align-items:start}
    .lines-panel-skeleton,.payment-panel-skeleton{display:grid;gap:18px;padding:var(--smp-space-6)}
    .meta-row-skeleton{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:14px}
    .meta-field-skeleton{display:grid;gap:6px;padding:var(--smp-space-3);border:1px solid var(--smp-border);border-radius:16px}
    .meta-label{height:12px}.meta-value{height:20px}
    .line-skeleton{display:grid;gap:10px;padding:var(--smp-space-4);border:1px solid var(--smp-border);border-radius:24px}
    .line-designation{height:18px;width:65%}
    .line-details{display:flex;gap:var(--smp-space-3)}
    .payment-panel-skeleton{border-inline-start:5px solid var(--smp-border)}
    .pay-pill{height:22px;border-radius:999px}.pay-total{height:40px;width:180px;margin-top:6px}.pay-label{height:14px}
    .pay-modes-skeleton{display:grid;grid-template-columns:1fr 1fr;gap:11px}
    .pay-mode{height:52px;border-radius:18px}
    .pay-input{height:44px;border-radius:15px}
    .pay-btn{height:48px;border-radius:13px;margin-top:10px}
    @media(max-width:1180px){.workspace-skeleton{grid-template-columns:1fr}.payment-panel-skeleton{position:static}.meta-row-skeleton{grid-template-columns:repeat(2,minmax(0,1fr))}}
    @media(max-width:820px){.meta-row-skeleton,.steps-skeleton{grid-template-columns:1fr}}
    :host-context(html[dir="rtl"]) .smp-skeleton{background:linear-gradient(270deg,var(--smp-border-soft,#F1F5F9) 25%,var(--smp-border,#E2E8F0) 50%,var(--smp-border-soft,#F1F5F9) 75%);background-size:200% 100%;animation:shimmer-rtl 1.5s ease-in-out infinite}
    :host-context(html[dir="rtl"]) .payment-panel-skeleton{border-inline-start:0;border-inline-end:5px solid var(--smp-border)}
    @keyframes shimmer-rtl{0%{background-position:-200% 0}100%{background-position:200% 0}}
  `],
})
export class InvoicePageSkeletonComponent {
  readonly trackByIndex = (i: number) => i;
}
