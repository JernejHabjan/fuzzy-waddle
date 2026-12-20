---
name: fuzzy-waddle-nestjs
description: Implement or review Fuzzy Waddle NestJS modules, services, HTTP controllers, Socket.IO gateways, authorization, and persistence.
---

# Fuzzy Waddle NestJS

- The backend app lives in `apps/api`, transport contracts in `libs/api-interfaces`, and auth and guards in `apps/api/src/auth/`. Keep game logic in the owning module and reuse existing module, service, gateway and DTO patterns.
- New services implement a named contract and provide a stub that implements or satisfies it. Use shared IDs and event/request contracts, and prefer database enums for stable closed sets.
- Apply authorization and validation at the authoritative entry point. Narrow incoming websocket payloads from `unknown` with named guards and pass typed DTOs or shared contracts internally.
- Check guard coverage, API/client contract drift, hidden state mutation, and gateway disconnect cleanup. Document non-obvious authorization, retry or ordering invariants at the owning layer.
- When persisting authored or planned content, enforce the boundary between validated planning data and content eligible to launch or grant rewards.
