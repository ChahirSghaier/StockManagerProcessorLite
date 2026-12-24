import { PrivacyPolicyService } from './privacy-policy.service';

const policyText = `POLICY_REVISION: rev-1

=== FR ===
Texte français
Deuxième ligne.

=== EN ===
English text
Second line.

=== AR ===
النص العربي
السطر الثاني.
`;

describe('PrivacyPolicyService', () => {
  let service: PrivacyPolicyService;
  let originalApi: ElectronApi | undefined;
  let hadOwnApi: boolean;
  let getStatus: jasmine.Spy;
  let acceptPolicy: jasmine.Spy;

  beforeEach(() => {
    service = new PrivacyPolicyService();
    originalApi = window.electronAPI;
    hadOwnApi = Object.prototype.hasOwnProperty.call(window, 'electronAPI');
    getStatus = jasmine.createSpy('getPrivacyPolicyStatus');
    acceptPolicy = jasmine.createSpy('acceptPrivacyPolicy');
  });

  afterEach(() => {
    if (hadOwnApi) {
      Object.defineProperty(window, 'electronAPI', { configurable: true, value: originalApi });
    } else {
      delete window.electronAPI;
    }
  });

  function setElectronApi(status: PrivacyPolicyStatus): void {
    getStatus.and.resolveTo(status);
    Object.defineProperty(window, 'electronAPI', {
      configurable: true,
      value: {
        getPrivacyPolicyStatus: getStatus,
        acceptPrivacyPolicy: acceptPolicy,
      },
    });
  }

  it('selects the requested section from the shared multilingual policy text', async () => {
    setElectronApi({
      revision: 'rev-1',
      policyText,
      accepted: false,
      acceptedAt: null,
    });

    expect(await service.load('fr')).toBeFalse();
    expect(service.policyText()).toBe('Texte français\nDeuxième ligne.');
    service.setLanguage('ar');
    expect(service.policyText()).toBe('النص العربي\nالسطر الثاني.');
  });

  it('requires a new acceptance when the policy revision changes', async () => {
    setElectronApi({
      revision: 'rev-2',
      policyText: policyText.replace('rev-1', 'rev-2'),
      accepted: false,
      acceptedAt: null,
    });

    expect(await service.load('en')).toBeFalse();
    expect(service.revision()).toBe('rev-2');
  });

  it('persists and confirms acceptance for the currently loaded revision', async () => {
    setElectronApi({
      revision: 'rev-1',
      policyText,
      accepted: false,
      acceptedAt: null,
    });
    await service.load('fr');
    acceptPolicy.and.resolveTo({
      accepted: true,
      revision: 'rev-1',
      acceptedAt: '2026-10-25T00:00:00.000Z',
    });

    await service.acceptCurrentRevision();

    expect(acceptPolicy).toHaveBeenCalledOnceWith('rev-1');
    expect(service.accepted()).toBeTrue();
    expect(service.acceptedAt()).toBe('2026-10-25T00:00:00.000Z');
  });

  it('rejects an acceptance response for a stale policy revision', async () => {
    setElectronApi({
      revision: 'rev-1',
      policyText,
      accepted: false,
      acceptedAt: null,
    });
    await service.load('fr');
    acceptPolicy.and.resolveTo({
      accepted: true,
      revision: 'rev-0',
      acceptedAt: '2026-10-25T00:00:00.000Z',
    });

    await expectAsync(service.acceptCurrentRevision()).toBeRejectedWithError(/could not be confirmed/i);
    expect(service.accepted()).toBeFalse();
  });
});
