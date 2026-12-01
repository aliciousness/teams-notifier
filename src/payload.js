import { debug, warning } from '@actions/core';

const STATUS_CARDS = {
  success: { style: 'good', title: '✅ Success!', summary: 'Success Message' },
  failure: { style: 'attention', title: '❌ Failure!', summary: 'Failure Message' },
  skipped: { style: 'warning', title: '🟠 Skipped!', summary: 'Skipped Message' },
  cancelled: { style: 'warning', title: '🟠 Cancelled!', summary: 'Cancelled Message' },
};

function buildAdaptiveCard(status, message, buildUrl) {
  const normalizedStatus = status.toString().toLowerCase();
  debug(`DEBUG status: ${normalizedStatus}`);

  const card = STATUS_CARDS[normalizedStatus];
  if (!card) {
    warning(`Unexpected status value: ${normalizedStatus}`);
    warning('The status input should be success, failure, skipped, or cancelled.');
    throw new Error(
      'Invalid status. Try using the needs.<job_id>.result found here: https://docs.github.com/en/actions/writing-workflows/choosing-what-your-workflow-does/accessing-contextual-information-about-workflow-runs#needs-context'
    );
  }

  const { style, title, summary } = card;
  debug(`DEBUG Payload style: ${style}`);
  debug(`DEBUG Payload title: ${title}`);

  // The Workflows trigger "When a Teams webhook request is received" expects a message with Adaptive Card attachments.
  return {
    type: 'message',
    summary,
    attachments: [
      {
        contentType: 'application/vnd.microsoft.card.adaptive',
        contentUrl: null,
        content: {
          $schema: 'http://adaptivecards.io/schemas/adaptive-card.json',
          type: 'AdaptiveCard',
          version: '1.4',
          msteams: { width: 'Full' },
          body: [
            {
              type: 'Container',
              style,
              bleed: true,
              items: [
                {
                  type: 'TextBlock',
                  text: title,
                  weight: 'Bolder',
                  size: 'Medium',
                  wrap: true,
                },
              ],
            },
            {
              type: 'TextBlock',
              text: message,
              wrap: true,
            },
          ],
          actions: [
            {
              type: 'Action.OpenUrl',
              title: 'View Build',
              url: buildUrl,
            },
          ],
        },
      },
    ],
  };
}

export { buildAdaptiveCard };
