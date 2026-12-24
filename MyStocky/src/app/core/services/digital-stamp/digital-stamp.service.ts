import { Injectable } from '@angular/core';
import { BehaviorSubject, Observable } from 'rxjs';
import { DigitalStampConfig, DEFAULT_DIGITAL_STAMP_CONFIG } from './digital-stamp.model';

const CONFIG_KEY = 'digital_stamp_config';

@Injectable({
  providedIn: 'root',
})
export class DigitalStampService {
  private configSubject = new BehaviorSubject<DigitalStampConfig>(DEFAULT_DIGITAL_STAMP_CONFIG);

  config$: Observable<DigitalStampConfig> = this.configSubject.asObservable();

  constructor() {
    this.loadConfig();
  }

  getConfig(): DigitalStampConfig {
    return this.configSubject.value;
  }

  updateConfig(config: Partial<DigitalStampConfig>): void {
    const current = this.configSubject.value;
    const updated = { ...current, ...config };
    this.configSubject.next(updated);
    this.saveConfigToStorage(updated);
  }

  setConfig(config: DigitalStampConfig): void {
    this.configSubject.next(config);
    this.saveConfigToStorage(config);
  }

  resetConfig(): void {
    this.configSubject.next(DEFAULT_DIGITAL_STAMP_CONFIG);
    localStorage.removeItem(CONFIG_KEY);
  }

  private loadConfig(): void {
    try {
      const configJson = localStorage.getItem(CONFIG_KEY);
      if (configJson) {
        const config = JSON.parse(configJson) as DigitalStampConfig;
        this.configSubject.next(config);
      }
    } catch (e) {
      // console.error('Failed to load digital stamp config:', e);
    }
  }

  private saveConfigToStorage(config: DigitalStampConfig): void {
    try {
      localStorage.setItem(CONFIG_KEY, JSON.stringify(config));
    } catch (e) {
      // console.error('Failed to save digital stamp config:', e);
    }
  }

  generateStampHtml(config: DigitalStampConfig = this.getConfig()): string {
    if (!config.enabled) return '';

    const positionClass = this.getPositionClass(config.stampPosition);
    const sizeClass = this.getSizeClass(config.stampSize);

    return `
      <div class="digital-stamp ${positionClass} ${sizeClass}" style="opacity: ${config.stampOpacity}">
        ${config.logoUrl ? `<img src="${config.logoUrl}" alt="Logo" class="stamp-logo" />` : ''}
        <div class="stamp-content">
          <h4>${config.companyName || 'Company'}</h4>
          ${config.companyAddress ? `<p>${config.companyAddress}</p>` : ''}
          ${config.companyPhone ? `<p>Tel: ${config.companyPhone}</p>` : ''}
          ${config.companyEmail ? `<p>Email: ${config.companyEmail}</p>` : ''}
          ${config.taxId ? `<p>Matricule fiscale: ${config.taxId}</p>` : ''}
          ${config.siret ? `<p>SIRET: ${config.siret}</p>` : ''}
          ${config.vatNumber ? `<p>TVA: ${config.vatNumber}</p>` : ''}
          ${config.customText ? `<p class="custom-text">${config.customText}</p>` : ''}
        </div>
        ${config.signatureUrl ? `<img src="${config.signatureUrl}" alt="Signature" class="stamp-signature" />` : ''}
        ${config.footerText ? `<p class="footer-text">${config.footerText}</p>` : ''}
      </div>
    `;
  }

  public getPositionClass(position: string): string {
    switch (position) {
      case 'top-left':
        return 'position-top-left';
      case 'top-right':
        return 'position-top-right';
      case 'bottom-left':
        return 'position-bottom-left';
      case 'bottom-right':
        return 'position-bottom-right';
      case 'center':
        return 'position-center';
      default:
        return 'position-bottom-right';
    }
  }

  public getSizeClass(size: string): string {
    switch (size) {
      case 'small':
        return 'size-small';
      case 'medium':
        return 'size-medium';
      case 'large':
        return 'size-large';
      default:
        return 'size-medium';
    }
  }

  getStampStyles(): string {
    return `
      .digital-stamp {
        position: absolute;
        border: 2px solid #333;
        border-radius: 8px;
        padding: 12px;
        background: rgba(255, 255, 255, 0.95);
        box-shadow: 0 2px 8px rgba(0, 0, 0, 0.1);
        max-width: 200px;
        font-family: Arial, sans-serif;
      }
      .digital-stamp.position-top-left { top: 20px; inset-inline-start: 20px; }
      .digital-stamp.position-top-right { top: 20px; inset-inline-end: 20px; }
      .digital-stamp.position-bottom-left { bottom: 20px; inset-inline-start: 20px; }
      .digital-stamp.position-bottom-right { bottom: 20px; inset-inline-end: 20px; }
      .digital-stamp.position-center { top: 50%; inset-inline-start: 50%; transform: translate(-50%, -50%); }
      .digital-stamp.size-small { max-width: 150px; font-size: 10px; }
      .digital-stamp.size-medium { max-width: 200px; font-size: 12px; }
      .digital-stamp.size-large { max-width: 280px; font-size: 14px; }
      .stamp-logo {
        max-width: 100%;
        height: auto;
        max-height: 40px;
        object-fit: contain;
        margin-bottom: 8px;
      }
      .stamp-signature {
        max-width: 100%;
        height: auto;
        max-height: 30px;
        object-fit: contain;
        margin-top: 8px;
      }
      .stamp-content h4 {
        margin: 0 0 8px 0;
        font-size: 1.1em;
        font-weight: bold;
        color: #333;
      }
      .stamp-content p {
        margin: 4px 0;
        font-size: 0.9em;
        color: #555;
        line-height: 1.3;
      }
      .stamp-content .custom-text {
        font-style: italic;
        color: #666;
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #ddd;
      }
      .footer-text {
        margin-top: 8px;
        padding-top: 8px;
        border-top: 1px solid #ddd;
        font-size: 0.85em;
        color: #666;
        text-align: center;
      }
    `;
  }
}
