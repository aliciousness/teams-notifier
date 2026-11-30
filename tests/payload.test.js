import { vi, describe, test, expect } from 'vitest';

vi.mock('@actions/core', () => ({
  debug: vi.fn(),
  warning: vi.fn(),
}));

const { buildAdaptiveCard } = await import('../src/payload.js');

const buildUrl = 'https://github.com/org/repo/actions/runs/123';

describe('buildAdaptiveCard', () => {
  test.each([
    ['success', 'good', '✅ Success!'],
    ['FAILURE', 'attention', '❌ Failure!'],
    ['skipped', 'warning', '🟠 Skipped!'],
    ['cancelled', 'warning', '🟠 Cancelled!'],
  ])('builds an Adaptive Card for %s', (status, style, title) => {
    const payload = buildAdaptiveCard(status, 'Deploy finished', buildUrl);

    expect(payload.type).toBe('message');
    expect(payload.attachments).toHaveLength(1);
    const [attachment] = payload.attachments;
    expect(attachment.contentType).toBe('application/vnd.microsoft.card.adaptive');

    const card = attachment.content;
    expect(card.type).toBe('AdaptiveCard');
    expect(card.body[0]).toMatchObject({ type: 'Container', style, items: [{ text: title }] });
    expect(card.body[1]).toMatchObject({ type: 'TextBlock', text: 'Deploy finished', wrap: true });
    expect(card.actions).toEqual([{ type: 'Action.OpenUrl', title: 'View Build', url: buildUrl }]);
  });

  test('throws on an invalid status', () => {
    expect(() => buildAdaptiveCard('unknown', 'msg', buildUrl)).toThrow(/Invalid status/);
  });
});
