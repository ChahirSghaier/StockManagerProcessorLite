import { TranslateLoader } from '@ngx-translate/core';
import { Observable, from, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';
import { HttpClient } from '@angular/common/http';
import { Injectable } from '@angular/core';

@Injectable()
export class ElectronTranslateLoader implements TranslateLoader {
  constructor(private http: HttpClient) {}

  getTranslation(lang: string): Observable<any> {
    const api = (window as any).electronAPI;
    if (api?.loadTranslation) {
      return from(api.loadTranslation(lang)).pipe(
        map(data => {
          if (!data) throw new Error(`Empty translation for ${lang}`);
          return data;
        }),
        catchError(err => {
          console.error('i18n IPC failed, falling back to HTTP:', err);
          return this.http.get(`./assets/i18n/${lang}.json`).pipe(
            catchError(err2 => {
              console.error('i18n HTTP fallback also failed:', err2);
              return of({});
            }),
          );
        }),
      );
    }
    return this.http.get(`./assets/i18n/${lang}.json`).pipe(
      catchError(err => {
        console.error('i18n HTTP failed, returning empty:', err);
        return of({});
      }),
    );
  }
}
