import { CanDeactivateFn } from '@angular/router';
import { TranslateService } from '@ngx-translate/core';
import { inject } from '@angular/core';

export interface ProductDraftAware {
  hasUnsavedChanges(): boolean;
}

export const confirmProductDraftDiscard: CanDeactivateFn<ProductDraftAware> = (component) => {
  if (!component.hasUnsavedChanges()) return true;
  return window.confirm(inject(TranslateService).instant('products.pricing_config.discard_changes_confirm'));
};
