import { TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { UserContextService } from './user-context.service';
import { AuthSessionService } from './auth-session.service';
import { SmpRole } from '../models/smp.types';

function createMockSession(role: SmpRole | null, gender: string | null) {
  const roleSignal = signal<SmpRole | null>(role);
  const genderSignal = signal<string | null>(gender);
  return {
    role: roleSignal.asReadonly(),
    gender: genderSignal.asReadonly(),
    user: signal(null).asReadonly(),
    token: signal(null).asReadonly(),
    isAuthenticated: signal(false),
    save: jasmine.createSpy('save'),
    clear: jasmine.createSpy('clear'),
  };
}

describe('UserContextService', () => {
  let service: UserContextService;

  describe('when role is ADMIN', () => {
    beforeEach(() => {
      const mockSession = createMockSession('ADMIN', null);
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should return admin persona', () => {
      const persona = service.rolePersona();
      expect(persona.tone).toBe('admin');
      expect(persona.icon).toBe('assets/files/admin.svg');
      expect(persona.labelKey).toBe('shell.admin_label');
    });

    it('should return admin tone and label', () => {
      expect(service.roleTone()).toBe('admin');
      expect(service.roleLabel()).toBe('shell.admin_label');
    });
  });

  describe('when role is AGENT with masculin gender', () => {
    beforeEach(() => {
      const mockSession = createMockSession('AGENT', 'masculin');
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should return agent persona with homme icon', () => {
      const persona = service.rolePersona();
      expect(persona.tone).toBe('agent');
      expect(persona.icon).toBe('assets/files/agent.svg');
      expect(persona.labelKey).toBe('shell.agent_label');
    });
  });

  describe('when role is AGENT with feminin gender', () => {
    beforeEach(() => {
      const mockSession = createMockSession('AGENT', 'feminin');
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should return agent persona with femme icon', () => {
      const persona = service.rolePersona();
      expect(persona.tone).toBe('agent');
      expect(persona.icon).toBe('assets/files/agent.svg');
    });
  });

  describe('when role is AGENT with null gender', () => {
    beforeEach(() => {
      const mockSession = createMockSession('AGENT', null);
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should default to homme icon', () => {
      const persona = service.rolePersona();
      expect(persona.icon).toBe('assets/files/agent.svg');
    });
  });

  describe('when role is null', () => {
    beforeEach(() => {
      const mockSession = createMockSession(null, null);
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should fall back to admin persona', () => {
      const persona = service.rolePersona();
      expect(persona.tone).toBe('admin');
      expect(persona.icon).toBe('assets/files/admin.svg');
    });
  });

  describe('updateContext', () => {
    beforeEach(() => {
      const mockSession = createMockSession('ADMIN', null);
      TestBed.configureTestingModule({
        providers: [
          UserContextService,
          { provide: AuthSessionService, useValue: mockSession },
        ],
      });
      service = TestBed.inject(UserContextService);
    });

    it('should merge partial context updates', () => {
      service.updateContext({ dailySales: 5000 });
      expect(service.context().dailySales).toBe(5000);
      expect(service.context().cash.status).toBe('AUCUNE');
      expect(service.context().dailyPayments).toBe(0);
    });

    it('should fully replace provided fields', () => {
      service.updateContext({
        cash: { status: 'OUVERTE', registerName: 'Caisse 1', openedAt: '08:00' },
        dailySales: 12000,
        dailyPayments: 8000,
        pendingApprovals: 3,
      });
      expect(service.context().cash.status).toBe('OUVERTE');
      expect(service.context().dailySales).toBe(12000);
    });
  });
});
