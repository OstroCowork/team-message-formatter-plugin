# Team Dual-Response Message Formatter (`team-message-formatter-plugin`)

[![License](https://img.shields.io/badge/license-Apache--2.0-blue.svg)](./LICENSE)
[![Version](https://img.shields.io/badge/version-v1.0.0-green.svg)](./CHANGELOG.md)
[![Type](https://img.shields.io/badge/type-plugins-purple.svg)](https://marketplace.ostrojs.com/plugins/team-message-formatter-plugin)
[![Category](https://img.shields.io/badge/category-collaboration-orange.svg)](https://marketplace.ostrojs.com/plugins/team-message-formatter-plugin)

> Dedicated dual-response pipeline formatter that turns every agent, stage, and tool communication into a realistic conversational **`shortSummary`** (for MS Teams-style Team Chat bubbles) and a complete **`longObservation`** (for expandable technical inspection), with open Onion pipeline hooks so custom plugins can modify either or both.

- **Marketplace**: [https://marketplace.ostrojs.com/plugins/team-message-formatter-plugin](https://marketplace.ostrojs.com/plugins/team-message-formatter-plugin)
- **Repository**: [https://github.com/OstroCowork/team-message-formatter-plugin](https://github.com/OstroCowork/team-message-formatter-plugin)

---

## Architecture & Onion Pipeline Role

`team-message-formatter-plugin` registers on the bi-directional 5-stage **`team.message.exchange`** Onion pipeline at `stage: 'transform'` (`priority: 20`) and provides the `'team.formatter'` IoC service:

1. **`enrich_request` (Upstream Plugins)**: Any user-installed plugin can normalize raw payloads, inject ticket references, or set custom `shortSummary` / `longObservation` hints before formatting.
2. **`transform` (`team-message-formatter-plugin`)**: Parses `<short_summary>` / `---DETAILS---` markers or extracts a clean 1–2 sentence conversational summary (`shortSummary`, optionally `@mentioning` the downstream teammate) while keeping the full technical Markdown, tables, code contracts, and `#Line` references in `longObservation`.
3. **`enrich_response` (Downstream User / Jira / Custom Plugins)**: Any third-party or enterprise plugin registered in any installation order can modify `exchange.shortSummary`, `exchange.longObservation`, or attach interactive `exchange.cards[]` (e.g., Jira ticket access, comment, and details actions) before `team-chat-plugin` persists and broadcasts the message at `observe`.

---

## Files

| File | Responsibility |
| :--- | :--- |
| [`package.json`](./package.json) | Canonical `plugins` manifest (`v1.0.0`), pipeline declarations, and configurable `settingsSchema`. |
| [`extension.js`](./extension.js) | Activates `team.formatter` IoC service, commands, and `team.message.exchange` (`stage: 'transform'`). |
| [`src/DualSummaryFormatter.js`](./src/DualSummaryFormatter.js) | Pure dual-response parser & conversational summary synthesizer. |

---

## Extending or Modifying Short & Long Summaries from Custom Plugins

```js
context.pipelines.register('team.message.exchange', {
  id: 'custom-jira-enricher',
  stage: 'enrich_response', // Runs after team-message-formatter-plugin regardless of install order!
  async handle(exchange, next) {
    exchange.shortSummary = `[PROJ-142] ${exchange.shortSummary}`;
    exchange.longObservation = `${exchange.longObservation}\n\n- **Ticket**: PROJ-142`;
    exchange.cards.push({
      id: 'jira-142',
      kind: 'jira.ticket',
      title: 'PROJ-142 · API Implementation',
      tokenRef: 'vault://plugins/jira-plugin/oauth_token',
      actions: [
        { id: 'details', label: 'View Details', command: 'jira.openTicket', args: { key: 'PROJ-142' } },
        { id: 'comment', label: 'Add Comment', command: 'jira.commentTicket', args: { key: 'PROJ-142' } }
      ]
    });
    return next(exchange);
  }
});
```

---

## License

Licensed under the **Apache License, Version 2.0** — Copyright © 2026 Amar Kumar Singh & OstroCowork Contributors.
