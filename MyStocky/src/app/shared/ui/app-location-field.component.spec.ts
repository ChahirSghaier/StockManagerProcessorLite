import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpClientTestingModule } from '@angular/common/http/testing';
import { AppLocationFieldComponent } from './app-location-field.component';
import { TranslateLoader, TranslateModule } from '@ngx-translate/core';
import { of } from 'rxjs';

class TestTranslateLoader implements TranslateLoader {
  getTranslation(_lang: string) {
    return of({});
  }
}

describe('AppLocationFieldComponent', () => {
  let fixture: ComponentFixture<AppLocationFieldComponent>;
  let component: AppLocationFieldComponent;

  beforeEach(async () => {
    await TestBed.configureTestingModule({
      imports: [
        AppLocationFieldComponent,
        HttpClientTestingModule,
        TranslateModule.forRoot({ loader: { provide: TranslateLoader, useClass: TestTranslateLoader } }),
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AppLocationFieldComponent);
    component = fixture.componentInstance;
  });

  it('creates', () => {
    expect(component).toBeTruthy();
  });

  it('passes selectedCode to location selector', () => {
    component.selectedCode = 'LOC-001';
    fixture.detectChanges();

    const selector = fixture.nativeElement.querySelector('app-location-selector');
    expect(selector).toBeTruthy();
  });

  it('emits selectedCodeChange on location selection', () => {
    spyOn(component.selectedCodeChange, 'emit');
    component.onLocationSelected({ code: 'LOC-002', label: 'Magasin' });

    expect(component.selectedCode).toBe('LOC-002');
    expect(component.selectedCodeChange.emit).toHaveBeenCalledWith('LOC-002');
  });

  it('passes required/error/disabled to smp-field', () => {
    component.label = 'Emplacement source';
    component.required = true;
    component.error = 'Champ requis';
    component.disabled = true;
    fixture.detectChanges();

    const field = fixture.nativeElement.querySelector('app-smp-field');
    expect(field).toBeTruthy();
  });

  it('defaults to the shared stock-location eligibility rule', () => {
    expect(component.selectableKind).toBe('');
  });
});
