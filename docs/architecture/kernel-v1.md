# Kernel Architecture v1.0

## Status: SEALED

This document defines the sealed execution kernel of SMP Lite. No future business domain may modify these contracts without a full architectural revision.

## Four System Layers

```
┌─────────────────────────────────────────────┐
│  Command Plane                               │
│  IntentRouter → Executors → Controllers      │
│  Only entry point for mutations              │
├─────────────────────────────────────────────┤
│  Event Spine                                 │
│  IntentLogService.recordIntent()             │
│  Every business action passes through here   │
├─────────────────────────────────────────────┤
│  Reasoning Layer                             │
│  IntentGraphService (BFS traversal)          │
│  CausalGraph building from edges             │
├─────────────────────────────────────────────┤
│  Control Layer                               │
│  InboxService + CausalIntegrityService       │
│  IntentCoverageService + GraphRenderer       │
└─────────────────────────────────────────────┘
```

## Invariants

1. Every inventory mutation is traceable to exactly one intent (no orphan movements).
2. Every causal edge's endpoints exist (no dangling edges).
3. The causal graph is always traversable from any root intent (BFS, depth-limited 5).
4. Every successful intent appears in the operational inbox.
5. Integrity anomalies are detectable: NO_MOVEMENT, BROKEN_CHAIN, ORPHAN_MOVEMENT, ORPHAN_EDGE, DUPLICATE_MOVEMENT.
6. Coverage is measured as three independent metrics: business graph, operational, instrumentation.

## Tag

`kernel-architecture-v1.0`
