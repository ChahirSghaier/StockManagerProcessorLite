import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { PrivacyPolicyService } from '../services/privacy-policy.service';
import { TranslationService } from '../services/translation.service';

export const privacyPolicyGuard: CanActivateFn = (_route, state) => {
  const policy = inject(PrivacyPolicyService);
  const router = inject(Router);
  const language = inject(TranslationService).getCurrentLanguage();

  return policy.load(language).then((accepted) => accepted
    ? true
    : router.createUrlTree(['/privacy-consent'], { queryParams: { returnUrl: state.url } }))
    .catch(() => router.createUrlTree(['/privacy-consent'], { queryParams: { returnUrl: state.url } }));
};
