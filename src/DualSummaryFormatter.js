'use strict';

/**
 * DualSummaryFormatter - Pure SRP formatter converting raw agent/stage/tool messages
 * into a realistic conversational `shortSummary` + technical `longObservation`.
 */
class DualSummaryFormatter {
  constructor(options = {}) {
    this.maxShortChars = Number(options.maxShortChars) > 0 ? Number(options.maxShortChars) : 220;
    this.autoTag = options.autoTag !== false;
  }

  configure(options = {}) {
    if (Number(options.maxShortChars) >= 80) {
      this.maxShortChars = Number(options.maxShortChars);
    }
    if (typeof options.autoTag === 'boolean') {
      this.autoTag = options.autoTag;
    }
  }

  formatDual(input = {}) {
    const raw = String(input.rawContent ?? input.content ?? '').trim();
    const explicitShort = typeof input.shortSummary === 'string' ? input.shortSummary.trim() : '';
    const explicitLong = typeof input.longObservation === 'string' ? input.longObservation.trim() : '';

    const split = this.splitExplicitMarkers(raw);
    const baseLong = explicitLong || split.longPart || raw || explicitShort || 'Completed step.';
    let baseShort = explicitShort || split.shortPart || this.synthesizeShortSummary(baseLong, input);

    baseShort = this.decorateRecipientMention(baseShort, input.recipient);
    baseShort = this.clampConversational(baseShort, this.maxShortChars);

    return {
      shortSummary: baseShort || 'Shared an update with the team.',
      longObservation: baseLong,
    };
  }

  splitExplicitMarkers(raw) {
    if (!raw) return { shortPart: '', longPart: '' };

    const xmlShort = raw.match(/<short_summary>([\s\S]*?)<\/short_summary>/i);
    const xmlLong = raw.match(/<long_observation>([\s\S]*?)<\/long_observation>/i);
    if (xmlShort) {
      const rest = xmlLong
        ? xmlLong[1].trim()
        : raw.replace(/<short_summary>[\s\S]*?<\/short_summary>/i, '').trim();
      return {
        shortPart: this.cleanPlainSentence(xmlShort[1]),
        longPart: rest || this.cleanPlainSentence(xmlShort[1]),
      };
    }

    const dividerIdx = raw.indexOf('---DETAILS---');
    if (dividerIdx >= 0) {
      const head = raw.slice(0, dividerIdx).trim();
      const tail = raw.slice(dividerIdx + '---DETAILS---'.length).trim();
      return {
        shortPart: this.cleanPlainSentence(head),
        longPart: tail || head,
      };
    }

    return { shortPart: '', longPart: raw };
  }

  synthesizeShortSummary(markdown, meta = {}) {
    if (!markdown) return 'Completed update.';

    const withoutFences = markdown
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/<details>[\s\S]*?<\/details>/gi, ' ');

    const lines = withoutFences
      .split(/\r?\n/)
      .map((line) => line.trim())
      .filter((line) => {
        if (!line) return false;
        if (/^\|[-:\s|]+\|$/.test(line)) return false;
        if (line.startsWith('|') && line.endsWith('|')) return false;
        if (/^[-*_]{3,}$/.test(line)) return false;
        if (/^#{1,6}\s+/.test(line)) return false;
        return true;
      });

    const candidateLines = [];
    for (const line of lines) {
      const cleaned = this.cleanPlainSentence(line);
      if (cleaned.length >= 12) {
        candidateLines.push(cleaned);
      }
      if (candidateLines.join(' ').length >= this.maxShortChars) break;
      if (candidateLines.length >= 2) break;
    }

    if (candidateLines.length > 0) {
      return candidateLines.join(' ');
    }

    const fallbackHeading = markdown
      .split(/\r?\n/)
      .map((l) => this.cleanPlainSentence(l))
      .find((l) => l.length > 3);

    if (fallbackHeading) return fallbackHeading;
    return meta.stageName ? `Finished ${meta.stageName} and shared detailed notes.` : 'Shared detailed findings.';
  }

  cleanPlainSentence(text) {
    return String(text || '')
      .replace(/^#{1,6}\s+/, '')
      .replace(/^[-*+]\s+(\[[ xX]\]\s*)?/, '')
      .replace(/^\d+\.\s+/, '')
      .replace(/\*\*([^*]+)\*\*/g, '$1')
      .replace(/__([^_]+)__/g, '$1')
      .replace(/`([^`]+)`/g, '$1')
      .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
      .replace(/\s+/g, ' ')
      .trim();
  }

  decorateRecipientMention(shortText, recipient) {
    if (!this.autoTag || !shortText || !recipient || recipient === 'team') return shortText;
    const rawName = typeof recipient === 'string'
      ? recipient
      : (recipient.humanName || recipient.name || '');
    const human = String(rawName).split('·')[0].trim();
    if (!human || human.toLowerCase() === 'team') return shortText;
    if (shortText.toLowerCase().includes(`@${human.toLowerCase()}`)) return shortText;
    return `@${human} ${shortText}`;
  }

  clampConversational(text, limit) {
    const normalized = String(text || '').replace(/\s+/g, ' ').trim();
    if (normalized.length <= limit) return normalized;

    const slice = normalized.slice(0, limit);
    const sentenceEnd = Math.max(slice.lastIndexOf('. '), slice.lastIndexOf('! '), slice.lastIndexOf('? '));
    if (sentenceEnd >= Math.floor(limit * 0.45)) {
      return slice.slice(0, sentenceEnd + 1).trim();
    }
    const wordEnd = slice.lastIndexOf(' ');
    return `${(wordEnd > 40 ? slice.slice(0, wordEnd) : slice).trim()}...`;
  }
}

module.exports = { DualSummaryFormatter };
