/**
 * Focuses the first form field that has a validation error.
 * Looks for .has-error containers and focuses the first input/select inside.
 */
export function focusFirstError(): void {
  setTimeout(() => {
    const errorField = document.querySelector('.has-error input, .has-error select, .has-error [role="combobox"]');
    if (errorField instanceof HTMLElement) {
      errorField.focus();
    } else {
      // Fallback: focus the validation summary
      const summary = document.querySelector('[role="alert"]');
      if (summary instanceof HTMLElement) {
        summary.focus();
      }
    }
  });
}
