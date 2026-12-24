import { animate, animateChild, group, query, stagger, state, style, transition, trigger } from '@angular/animations';

export const fadeSlideUp = trigger('fadeSlideUp', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateY(18px)' }),
    animate('.42s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateY(0)' })),
  ]),
]);

export const fadeSlideRight = trigger('fadeSlideRight', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateX(-18px)' }),
    animate('.38s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateX(0)' })),
  ]),
]);

export const fadeSlideRightRtl = trigger('fadeSlideRightRtl', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateX(18px)' }),
    animate('.38s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateX(0)' })),
  ]),
]);

export const fadeSlideInline = trigger('fadeSlideInline', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateX(-18px)' }),
    animate('.38s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateX(0)' })),
  ]),
]);

export const fadeSlideInlineRtl = trigger('fadeSlideInlineRtl', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateX(18px)' }),
    animate('.38s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateX(0)' })),
  ]),
]);

export const listStagger = trigger('listStagger', [
  transition('* => *', [
    query(':enter', [
      style({ opacity: 0, transform: 'translateY(14px)' }),
      stagger('55ms', [
        animate('.32s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateY(0)' })),
      ]),
    ], { optional: true }),
  ]),
]);

export const kpiCounter = trigger('kpiCounter', [
  transition(':enter', [
    style({ opacity: 0, transform: 'scale(.92)' }),
    animate('.45s cubic-bezier(.34,1.56,.64,1)', style({ opacity: 1, transform: 'scale(1)' })),
  ]),
]);

export const expandCollapse = trigger('expandCollapse', [
  transition(':enter', [
    style({ height: 0, opacity: 0, overflow: 'hidden' }),
    animate('.3s ease-out', style({ height: '*', opacity: 1 })),
  ]),
  transition(':leave', [
    style({ height: '*', opacity: 1, overflow: 'hidden' }),
    animate('.25s ease-in', style({ height: 0, opacity: 0 })),
  ]),
]);

export const routeTransition = trigger('routeTransition', [
  transition('* <=> *', [
    style({ opacity: 0, transform: 'translateY(12px)' }),
    animate('.35s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateY(0)' })),
  ]),
]);

export const dashboardSection = trigger('dashboardSection', [
  transition(':enter', [
    style({ opacity: 0, transform: 'translateY(24px)' }),
    animate('.5s cubic-bezier(.22,1,.36,1)', style({ opacity: 1, transform: 'translateY(0)' })),
  ]),
]);

export const cardHover = trigger('cardHover', [
  state('default', style({ transform: 'scale(1)', boxShadow: 'var(--smp-shadow-soft)' })),
  state('hovered', style({ transform: 'scale(1.012)', boxShadow: 'var(--smp-shadow-medium)' })),
  transition('default <=> hovered', animate('.2s ease')),
]);
