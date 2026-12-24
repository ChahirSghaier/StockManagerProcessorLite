import { CommonModule } from '@angular/common';
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterLink } from '@angular/router';
import { TranslatePipe } from '@ngx-translate/core';
import { PageHeaderComponent } from '../../../shared/ui/page-header.component';
import { DigitalStampConfigComponent } from '../components/digital-stamp-config.component';

@Component({
  selector: 'app-stamp-settings-page',
  standalone: true,
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [CommonModule, RouterLink, PageHeaderComponent, DigitalStampConfigComponent, TranslatePipe],
  template: `
    <app-page-header
      [eyebrow]="'settings.stamp_pill' | translate"
      [title]="'settings.stamp_title' | translate"
      [description]="'settings.stamp_desc' | translate"
    >
      <a class="smp-action-secondary" routerLink="/app/settings">{{ 'common.back' | translate }}</a>
    </app-page-header>
    <app-digital-stamp-config />
  `,
})
export class StampSettingsPage {}
