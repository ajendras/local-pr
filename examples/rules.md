# LocalPR Review Guidelines

These rules are automatically concatenated into the system prompt for every review. Customize them for your team's standards, coding conventions, and risk profile. The LLM will only flag issues that violate these rules or represent clear, objective problems.

## Security
- Never trust user input in queries, file paths, shell commands, or database operations.
- Avoid unsafe deserialization (e.g. `JSON.parse` on untrusted data, `eval()`, `new Function()`).
- Use constant-time string comparison when checking secrets or tokens.
- Always validate and sanitize data before rendering or passing to templates.
- Enforce least-privilege and explicit allow-lists for any external resource access.

## Performance
- Prefer `for` loops over `.forEach()`, `.map()`, or `.reduce()` on large arrays or in hot paths.
- Avoid creating unnecessary objects, closures, or DOM queries inside loops.
- Use `Map`/`Set` instead of plain objects for frequent key-based lookups.
- Cache expensive computations (regex, DOM measurements, network responses).
- Prefer early returns and guard clauses to reduce nesting and cognitive load.

## Maintainability
- Keep functions and methods focused on a single responsibility and under 30 lines when possible.
- Use descriptive, intention-revealing names for variables, functions, classes, and files.
- Add JSDoc for all public APIs, complex logic, and non-obvious business rules.
- Remove dead code, commented-out blocks, and `console.*` statements before committing.
- Follow the existing code style and architectural patterns of the project.

## TypeScript Specific
- Prefer `unknown` over `any`; narrow types explicitly.
- Enable and respect `strictNullChecks`; avoid non-null assertions unless proven safe.
- Colocate types and interfaces with the code that uses them.
- Use discriminated unions instead of optional fields with type guards when modeling state.

## General
- Write code that is obvious, not clever.
- Prefer readability over micro-optimizations unless profiling shows a bottleneck.
- Ensure error messages are actionable and never expose sensitive information.

These guidelines are living documents — update them as your standards evolve.
