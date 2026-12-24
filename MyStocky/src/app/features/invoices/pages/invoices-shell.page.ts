import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';

@Component({
  selector: 'app-invoices-shell-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterOutlet, TranslatePipe],
  template: `
    <section class="route-stage">
      <router-outlet />
    </section>
  `,
  styles: [`
    :host{display:block;width:100%;min-width:0}.route-stage{min-height:200px}
  `],
})
export class InvoicesShellPage {}
