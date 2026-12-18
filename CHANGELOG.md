# Changelog — `team-message-formatter-plugin`

## 1.0.0 (2026-12-18)
- Initial `v1.0.0` release of `team-message-formatter-plugin`.
- Implemented `DualSummaryFormatter` producing paired `shortSummary` (conversational 1–2 sentence teammate message) and `longObservation` (full Markdown technical details, contracts, `#Line` notes, and logs).
- Registered order-independent `stage: 'transform'` middleware on `team.message.exchange` and `'team.formatter'` IoC service allowing upstream (`enrich_request`) and downstream (`enrich_response`) plugins to inspect and modify either or both responses.
