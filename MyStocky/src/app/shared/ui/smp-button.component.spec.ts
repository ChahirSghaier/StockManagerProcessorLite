import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SmpButtonComponent } from './smp-button.component';

@Component({
  standalone: true,
  imports: [SmpButtonComponent],
  template: `
    <form>
      <button smpButton type="submit" [loading]="loading" [disabled]="disabled" (click)="onClick()">
        Enregistrer
      </button>
    </form>
  `,
})
class SmpButtonHostComponent {
  loading = false;
  disabled = false;
  clicks = 0;

  onClick(): void {
    this.clicks += 1;
  }
}

describe('SmpButtonComponent', () => {
  let fixture: ComponentFixture<SmpButtonHostComponent>;
  let host: SmpButtonHostComponent;
  let button: HTMLButtonElement;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SmpButtonHostComponent],
    }).compileComponents();

    fixture = TestBed.createComponent(SmpButtonHostComponent);
    host = fixture.componentInstance;
    fixture.detectChanges();
    button = fixture.nativeElement.querySelector('button');
  });

  it('preserves submit behavior and provides a consistent minimum target size', () => {
    expect(button.type).toBe('submit');
    expect(getComputedStyle(button).minHeight).toBe('44px');
  });

  it('disables interaction and exposes busy state while loading', () => {
    host.loading = true;
    fixture.detectChanges();

    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-busy')).toBe('true');
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.querySelector('.smp-spinner')?.getAttribute('aria-hidden')).toBe('true');
    button.click();
    expect(host.clicks).toBe(0);
  });

  it('reflects the disabled input through the native control', () => {
    host.disabled = true;
    fixture.detectChanges();

    expect(button.disabled).toBeTrue();
    expect(button.getAttribute('aria-disabled')).toBe('true');
    expect(button.hasAttribute('aria-busy')).toBeFalse();
  });
});
