import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TranslateService } from '@ngx-translate/core';
import { EMPTY, of } from 'rxjs';
import { SmpPaginationComponent } from './smp-pagination.component';

describe('SmpPaginationComponent', () => {
  let fixture: ComponentFixture<SmpPaginationComponent>;
  let component: SmpPaginationComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [SmpPaginationComponent],
      providers: [{
        provide: TranslateService,
        useValue: {
          currentLang: 'fr',
          onLangChange: EMPTY,
          onTranslationChange: EMPTY,
          onFallbackLangChange: EMPTY,
          get: (key: string) => of(key),
          instant: (key: string) => key,
          getParsedResult: (key: string) => key,
        },
      }],
    }).compileComponents();

    fixture = TestBed.createComponent(SmpPaginationComponent);
    component = fixture.componentInstance;
    component.totalPages = 3;
    component.totalElements = 51;
    fixture.detectChanges();
  });

  afterEach(() => fixture.destroy());

  it('keeps page navigation and prevents moving beyond the first or last page', () => {
    const pageChanges: number[] = [];
    component.pageChange.subscribe(page => pageChanges.push(page));
    const buttons = fixture.nativeElement.querySelectorAll('.smp-pag-btn') as NodeListOf<HTMLButtonElement>;

    expect(buttons.length).toBe(2);
    expect(buttons[0].disabled).toBeTrue();
    expect(buttons[1].disabled).toBeFalse();
    buttons[1].click();
    expect(pageChanges).toEqual([1]);

    component.page = 2;
    fixture.detectChanges();
    const lastPageButtons = fixture.nativeElement.querySelectorAll('.smp-pag-btn') as NodeListOf<HTMLButtonElement>;
    expect(lastPageButtons[0].disabled).toBeFalse();
    expect(lastPageButtons[1].disabled).toBeTrue();
  });

  it('provides readable 44px targets and hides decorative arrows from assistive technology', () => {
    const buttons = fixture.nativeElement.querySelectorAll('.smp-pag-btn') as NodeListOf<HTMLButtonElement>;
    const arrow = fixture.nativeElement.querySelector('.smp-pag-arrow') as HTMLElement;

    expect(getComputedStyle(buttons[0]).minHeight).toBe('44px');
    expect(buttons[0].getAttribute('aria-label')).toBe('shared.data_table_prev');
    expect(arrow.getAttribute('aria-hidden')).toBe('true');
    expect(fixture.nativeElement.querySelector('.smp-pag-range').textContent).toContain('shared.data_table_results_other');
  });
});
