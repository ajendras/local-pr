# Changelog

All notable changes to this project are documented here. The format follows [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) and the project uses [Semantic Versioning](https://semver.org/).

## [Unreleased]

## [0.1.0] - 2026-12-12

### Added

- Fully Private — All inference happens locally via Ollama; no code or telemetry ever leaves your machine
- Custom Rules — Load project-specific guidelines from .localpr/rules.md that shape every LLM review
- Inline Comments — AI findings appear as gutter icons, hovers, and threaded editor comments
- Quick Fixes — One-click code actions let you apply LLM-suggested patches directly
- Review Panel — Clean Swiss-style webview aggregates results with severity filters and summaries
- Model Selector — Switch between any local model (llama3, mistral, phi3, etc.) per workspace
- Diff-Aware — Focuses reviews on git changes to simulate effective PR feedback
- Streaming UI — Live token streaming in the panel for near real-time review progress
