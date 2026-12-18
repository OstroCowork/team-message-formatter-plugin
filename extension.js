'use strict';

const { DualSummaryFormatter } = require('./src/DualSummaryFormatter.js');

/**
 * team-message-formatter-plugin
 * Dedicated dual-response formatting middleware on the 5-stage Onion Pipeline (`team.message.exchange`).
 * Produces:
 *   1. `shortSummary`: concise, realistic 1-2 sentence human teammate chat bubble text
 *   2. `longObservation`: full detailed technical observation, contracts, findings, or logs
 * Any user-installed plugin at `enrich_request` or `enrich_response` can modify either or both.
 */
class TeamMessageFormatterPlugin {
  constructor() {
    this.formatter = new DualSummaryFormatter();
    this.preserveCustomEdits = true;
    this.context = null;
  }

  async activate(context) {
    this.context = context;
    await this.reloadSettings();

    const serviceApi = {
      formatDual: (payload) => this.formatter.formatDual(payload),
      getConfig: () => ({
        maxShortSummaryChars: this.formatter.maxShortChars,
        autoTagDownstreamTeammate: this.formatter.autoTag,
        preserveCustomPluginEdits: this.preserveCustomEdits,
      }),
    };

    context.services.provide('team.formatter', serviceApi);

    context.commands.registerCommand('team-formatter.formatDual', async (payload) => {
      return this.formatter.formatDual(payload || {});
    });

    context.commands.registerCommand('team-formatter.getConfig', async () => {
      await this.reloadSettings();
      return serviceApi.getConfig();
    });

    context.pipelines.register('team.message.exchange', {
      id: 'team-message-formatter.dual-transform',
      stage: 'transform',
      priority: 20,
      handle: async (exchange, next) => {
        const req = (exchange && exchange.request) || {};
        const forceReformat = Boolean(exchange && exchange.bag && exchange.bag.forceReformat);

        const upstreamShort =
          this.preserveCustomEdits && !forceReformat && typeof exchange.shortSummary === 'string'
            ? exchange.shortSummary.trim()
            : '';
        const upstreamLong =
          this.preserveCustomEdits && !forceReformat && typeof exchange.longObservation === 'string'
            ? exchange.longObservation.trim()
            : '';

        const formatted = this.formatter.formatDual({
          rawContent: req.rawContent ?? req.content ?? '',
          shortSummary: upstreamShort || req.shortSummary || '',
          longObservation: upstreamLong || req.longObservation || '',
          sender: exchange.sender,
          recipient: exchange.recipient || req.recipient,
          stageName: req.stageName || (exchange.sender && exchange.sender.role) || '',
        });

        exchange.shortSummary = formatted.shortSummary;
        exchange.longObservation = formatted.longObservation;
        if (context.exchange && typeof context.exchange.setDualSummary === 'function') {
          context.exchange.setDualSummary(
            formatted.shortSummary,
            formatted.longObservation,
            'Formatted dual shortSummary + longObservation'
          );
        }

        const downstream = await next(exchange);

        // Guarantee downstream plugins (`enrich_response`) keep full freedom to modify either field
        // while ensuring neither field ever becomes empty.
        if (!downstream.shortSummary || !String(downstream.shortSummary).trim()) {
          downstream.shortSummary = formatted.shortSummary;
        }
        if (!downstream.longObservation || !String(downstream.longObservation).trim()) {
          downstream.longObservation = formatted.longObservation;
        }
        return downstream;
      },
    });

    context.pipelines.register('agent.communicate', {
      id: 'team-message-formatter.agent-handoff',
      priority: 20,
      handle: async (ctx, next) => {
        if (ctx && typeof ctx === 'object' && typeof ctx.content === 'string') {
          const dual = this.formatter.formatDual({
            rawContent: ctx.content,
            recipient: ctx.toAgentName || ctx.toStageId,
            stageName: ctx.fromStageName,
          });
          ctx.shortSummary = ctx.shortSummary || dual.shortSummary;
          ctx.longObservation = ctx.longObservation || dual.longObservation;
        }
        return next(ctx);
      },
    });
  }

  async reloadSettings() {
    if (!this.context || !this.context.settings || typeof this.context.settings.get !== 'function') return;
    try {
      const maxChars = await this.context.settings.get('maxShortSummaryChars');
      const autoTag = await this.context.settings.get('autoTagDownstreamTeammate');
      const preserve = await this.context.settings.get('preserveCustomPluginEdits');
      this.formatter.configure({
        maxShortChars: typeof maxChars === 'number' ? maxChars : 220,
        autoTag: typeof autoTag === 'boolean' ? autoTag : true,
      });
      if (typeof preserve === 'boolean') {
        this.preserveCustomEdits = preserve;
      }
    } catch {
      // keep defaults
    }
  }

  formatDual(payload) {
    return this.formatter.formatDual(payload || {});
  }

  deactivate() {
    this.context = null;
  }
}

const instance = new TeamMessageFormatterPlugin();

const manifest = require('./package.json');

module.exports = {
  getManifest: () => manifest,
  activate: (ctx) => instance.activate(ctx),
  deactivate: () => instance.deactivate(),
  formatDual: (payload) => instance.formatDual(payload),
  DualSummaryFormatter,
};
