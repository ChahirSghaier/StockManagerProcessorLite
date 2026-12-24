import { AuthSessionService } from './auth-session.service';
import { CurrentUser, LoginResponse } from '../models/smp.types';

const TEST_USER: CurrentUser = {
  id: 'user-1',
  fullName: 'Test Admin',
  role: 'ADMIN',
  preferredLanguage: 'fr',
  gender: 'masculin',
};

const TEST_LOGIN: LoginResponse = {
  token: 'test-token-123',
  user: TEST_USER,
};

describe('AuthSessionService', () => {
  let service: AuthSessionService;

  beforeEach(() => {
    localStorage.clear();
    service = new AuthSessionService();
  });

  afterEach(() => {
    localStorage.clear();
  });

  it('should start with null token and user', () => {
    expect(service.token()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
    expect(service.role()).toBeNull();
    expect(service.gender()).toBeNull();
  });

  it('should save login response and expose properties', () => {
    service.save(TEST_LOGIN);
    expect(service.token()).toBe('test-token-123');
    expect(service.user()).toEqual(TEST_USER);
    expect(service.isAuthenticated()).toBeTrue();
    expect(service.role()).toBe('ADMIN');
    expect(service.gender()).toBe('masculin');
  });

  it('should persist to localStorage', () => {
    service.save(TEST_LOGIN);
    expect(localStorage.getItem('smp.auth.token.v1')).toBe('test-token-123');
    expect(JSON.parse(localStorage.getItem('smp.auth.user.v1')!)).toEqual(TEST_USER);
  });

  it('should recover state from localStorage on construction', () => {
    localStorage.setItem('smp.auth.token.v1', 'recovered-token');
    localStorage.setItem('smp.auth.user.v1', JSON.stringify(TEST_USER));
    service = new AuthSessionService();
    expect(service.token()).toBe('recovered-token');
    expect(service.user()).toEqual(TEST_USER);
    expect(service.isAuthenticated()).toBeTrue();
    expect(service.gender()).toBe('masculin');
  });

  it('should clear session and remove from localStorage', () => {
    service.save(TEST_LOGIN);
    service.clear();
    expect(service.token()).toBeNull();
    expect(service.user()).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
    expect(localStorage.getItem('smp.auth.token.v1')).toBeNull();
    expect(localStorage.getItem('smp.auth.user.v1')).toBeNull();
  });

  it('should handle corrupted localStorage gracefully', () => {
    localStorage.setItem('smp.auth.token.v1', 'bad-token');
    localStorage.setItem('smp.auth.user.v1', 'not-json');
    service = new AuthSessionService();
    expect(service.user()).toBeNull();
    expect(localStorage.getItem('smp.auth.user.v1')).toBeNull();
  });

  it('clears stored sessions with retired or unsupported roles', () => {
    localStorage.setItem('smp.auth.token.v1', 'retired-token');
    localStorage.setItem('smp.auth.user.v1', JSON.stringify({ ...TEST_USER, role: 'CAISSIER' }));

    service = new AuthSessionService();

    expect(service.user()).toBeNull();
    expect(service.token()).toBeNull();
    expect(service.isAuthenticated()).toBeFalse();
    expect(localStorage.getItem('smp.auth.token.v1')).toBeNull();
    expect(localStorage.getItem('smp.auth.user.v1')).toBeNull();
  });

  it('should return null gender when user has no gender field', () => {
    const userNoGender: CurrentUser = { id: 'u2', fullName: 'No Gender', role: 'AGENT' };
    service.save({ token: 't2', user: userNoGender });
    expect(service.gender()).toBeNull();
  });
});
