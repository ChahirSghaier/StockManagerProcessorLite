import { Injectable, signal } from '@angular/core';

export type PrivacyPolicyLanguage = 'fr' | 'en' | 'ar';

interface PolicyFileStatus {
  revision: string;
  policyText: string;
  accepted: boolean;
  acceptedAt: string | null;
}

const CONSENT_KEY = 'smp.privacy-policy-consent';

@Injectable({ providedIn: 'root' })
export class PrivacyPolicyService {
  readonly revision = signal('');
  readonly policyText = signal('');
  readonly accepted = signal(false);
  readonly acceptedAt = signal<string | null>(null);
  readonly loading = signal(false);
  readonly error = signal<string | null>(null);

  private rawPolicyText = '';

  async load(language: PrivacyPolicyLanguage): Promise<boolean> {
    this.loading.set(true);
    this.error.set(null);
    try {
      const status = await this.readStatus();
      this.applyStatus(status, language);
      return status.accepted;
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);
      this.error.set(message);
      throw error;
    } finally {
      this.loading.set(false);
    }
  }

  setLanguage(language: PrivacyPolicyLanguage): void {
    if (this.rawPolicyText) this.policyText.set(this.localizedText(this.rawPolicyText, language));
  }

  async acceptCurrentRevision(): Promise<void> {
    const revision = this.revision();
    if (!revision) throw new Error('Privacy policy has not been loaded.');

    let result: { accepted: boolean; revision: string; acceptedAt: string };
    if (window.electronAPI?.acceptPrivacyPolicy) {
      result = await window.electronAPI.acceptPrivacyPolicy(revision);
    } else {
      const acceptedAt = new Date().toISOString();
      localStorage.setItem(CONSENT_KEY, JSON.stringify({ revision, acceptedAt }));
      result = { accepted: true, revision, acceptedAt };
    }

    if (!result.accepted || result.revision !== revision || !result.acceptedAt) {
      throw new Error('Privacy policy acceptance could not be confirmed.');
    }
    this.acceptedAt.set(result.acceptedAt);
    this.accepted.set(true);
  }

  private async readStatus(): Promise<PolicyFileStatus> {
    if (window.electronAPI?.getPrivacyPolicyStatus) {
      return window.electronAPI.getPrivacyPolicyStatus();
    }

    const response = await fetch('./assets/legal/privacy-policy.txt', { cache: 'no-store' });
    if (!response.ok) {
      throw new Error(`Privacy policy could not be loaded (HTTP ${response.status}).`);
    }
    const policyText = await response.text();
    const revision = this.readRevision(policyText);
    const saved = localStorage.getItem(CONSENT_KEY);
    let savedRevision = '';
    let acceptedAt: string | null = null;
    if (saved) {
      const record: unknown = JSON.parse(saved);
      if (!record || typeof record !== 'object' || !('revision' in record) || !('acceptedAt' in record)
        || typeof record.revision !== 'string' || typeof record.acceptedAt !== 'string') {
        throw new Error('Stored privacy policy acceptance is invalid.');
      }
      savedRevision = record.revision;
      acceptedAt = record.acceptedAt;
    }

    return {
      revision,
      policyText,
      accepted: savedRevision === revision,
      acceptedAt: savedRevision === revision ? acceptedAt : null,
    };
  }

  private applyStatus(status: PolicyFileStatus, language: PrivacyPolicyLanguage): void {
    if (!status.policyText || !status.revision || this.readRevision(status.policyText) !== status.revision) {
      throw new Error('Privacy policy file and revision are missing or inconsistent.');
    }
    this.rawPolicyText = status.policyText;
    this.revision.set(status.revision);
    this.policyText.set(this.localizedText(status.policyText, language));
    this.accepted.set(status.accepted);
    this.acceptedAt.set(status.acceptedAt);
  }

  private readRevision(text: string): string {
    const revision = text.match(/^POLICY_REVISION:\s*([A-Za-z0-9._-]+)\s*$/m)?.[1];
    if (!revision) throw new Error('Privacy policy revision is missing.');
    return revision;
  }

  private localizedText(text: string, language: PrivacyPolicyLanguage): string {
    const sections = text.split(/^=== (FR|EN|AR) ===\s*$/m);
    for (let index = 1; index < sections.length; index += 2) {
      if (sections[index].toLowerCase() === language) {
        const localizedText = sections[index + 1]?.trim();
        if (localizedText) return localizedText;
      }
    }
    throw new Error(`Privacy policy translation is missing for ${language}.`);
  }
}
