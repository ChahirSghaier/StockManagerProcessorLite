import { HttpClient } from '@angular/common/http';
import { Injectable, inject } from '@angular/core';
import { Observable, tap } from 'rxjs';
import { LoginRequest, LoginResponse, TokenValidationResponse } from '../models/smp.types';
import { ApiUrlService } from '../services/api-url.service';
import { AuthSessionService } from '../services/auth-session.service';

@Injectable({ providedIn: 'root' })
export class AuthRepository {
  private readonly http = inject(HttpClient);
  private readonly api = inject(ApiUrlService);
  private readonly session = inject(AuthSessionService);

  login(request: LoginRequest): Observable<LoginResponse> {
    return this.http.post<LoginResponse>(this.api.url('/auth/login'), request).pipe(
      tap((response) => this.session.save(response)),
    );
  }

  logout(): void {
    this.session.clear();
  }

  validateToken(token: string): Observable<TokenValidationResponse> {
    return this.http.post<TokenValidationResponse>(this.api.url('/auth/validate'), { token });
  }
}