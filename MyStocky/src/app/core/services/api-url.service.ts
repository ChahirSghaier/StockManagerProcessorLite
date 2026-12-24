import { Injectable, inject } from '@angular/core';
import { LocalConfigService } from './local-config.service';

@Injectable({ providedIn: 'root' })
export class ApiUrlService {
  private readonly config = inject(LocalConfigService);

  url(path: string): string {
    const normalized = path.startsWith('/') ? path : `/${path}`;
    return `${this.config.apiBaseUrl()}${normalized}`;
  }
}