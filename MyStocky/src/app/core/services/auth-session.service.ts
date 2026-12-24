import { Injectable, computed, signal } from '@angular/core';
import { CurrentUser, LoginResponse } from '../models/smp.types';

const TOKEN_KEY = 'smp.auth.token.v1';
const USER_KEY = 'smp.auth.user.v1';

@Injectable({ providedIn: 'root' })
export class AuthSessionService {
  private readonly userSignal = signal<CurrentUser | null>(this.readUser());
  private readonly tokenSignal = signal<string | null>(localStorage.getItem(TOKEN_KEY));

  readonly token = this.tokenSignal.asReadonly();
  readonly user = this.userSignal.asReadonly();
  readonly isAuthenticated = computed(() => Boolean(this.tokenSignal() && this.userSignal()));
  readonly role = computed(() => this.userSignal()?.role ?? null);
  readonly gender = computed(() => this.userSignal()?.gender ?? null);

  save(login: LoginResponse): void {
    localStorage.setItem(TOKEN_KEY, login.token);
    localStorage.setItem(USER_KEY, JSON.stringify(login.user));
    this.tokenSignal.set(login.token);
    this.userSignal.set(login.user);
  }

  clear(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
    this.tokenSignal.set(null);
    this.userSignal.set(null);
  }

  private readUser(): CurrentUser | null {
    const raw = localStorage.getItem(USER_KEY);
    if (!raw) {
      localStorage.removeItem(TOKEN_KEY);
      return null;
    }

    try {
      const user = JSON.parse(raw) as CurrentUser;
      if (user.role !== 'ADMIN' && user.role !== 'AGENT') {
        this.clearStoredSession();
        return null;
      }
      return user;
    } catch {
      this.clearStoredSession();
      return null;
    }
  }

  private clearStoredSession(): void {
    localStorage.removeItem(TOKEN_KEY);
    localStorage.removeItem(USER_KEY);
  }
}
