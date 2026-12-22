/**
 * A reply that stopped before it was finished: it ran out of room, or it never matched the JSON shape asked for
 * ("schema_enforcement_failed", which Opus 5.6 and Sonnet 5.6 can return with a 200). Either way its text may be
 * cut-off JSON, so it's thrown away, never parsed
 */
export const cutOff = (stop: string | null | undefined) => stop === 'max_tokens' || stop === 'schema_enforcement_failed';

/** Just the second kind, for the replies that say how much was cut off or fall back on their own */
export const shapeFailed = (stop: string | null | undefined) => stop === 'schema_enforcement_failed';
