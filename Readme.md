
<!-- action-docs-header source="action.yml" -->

<!-- action-docs-header source="action.yml" -->

## Microsoft Teams setup

> [!TIP]
> Run `./scripts/setup-teams-channel.sh` from this repo to be walked through every step below for one repo: creating the channel and workflow, sending a test card, adding a co-owner, and saving the `TEAMS_WORKFLOW_URL` repo secret. Run it once per repo that sends notifications.

Microsoft retired Office 365 Connectors in Teams, including connector-based Incoming Webhooks (`*.webhook.office.com`), in May 2026. This action instead posts an [Adaptive Card](https://adaptivecards.io/) to a **Microsoft Teams Workflows** (Power Automate) flow that uses the **When a Teams webhook request is received** trigger.

1. In Microsoft Teams, open the target channel, select **More options (...)** > **Workflows**.
2. Choose the **Send webhook alerts to a channel** template, select the team and channel, then **Save**.
3. Copy the generated workflow URL and store it as a GitHub Actions secret (for example `TEAMS_WORKFLOW_URL`).
4. In Power Automate, add co-owners to the workflow so it keeps working if the original owner leaves the organization.

> [!IMPORTANT]
> The workflow URL contains a signature (`sig=`) that grants permission to post to the channel. Treat it as a credential: keep it in secrets and never commit it. The action masks it in logs.

```yaml
- uses: gce-digital-marketing-infrastructure/ACTION-teams-notifier@v3
  with:
    workflow_url: ${{ secrets.TEAMS_WORKFLOW_URL }}
    message: "Deployment finished"
    status: ${{ needs.deploy.result }}
```

### Migrating from v2 (Office 365 Connector Incoming Webhook)

1. Create a Teams Workflows flow as described above. Existing `webhook.office.com` URLs no longer deliver messages.
2. Store the new URL as a secret.
3. Replace the `webhook_url` input with `workflow_url`. Passing only `webhook_url` fails the step with a migration message.
4. Delete the old connector webhook secrets.

### Delivery and failures

- Workflows respond with `202 Accepted` once the flow run is queued; the card appears in the channel a few seconds later. Failures that happen inside the flow afterwards are visible in the workflow's run history in Power Automate, not in the action log.
- Non-2xx responses (for example a disabled or deleted workflow) fail the step with the HTTP status and response body.
- Throttled requests (`429 Too Many Requests`) are retried up to 3 times, honoring `Retry-After`.
- Teams messages are limited to roughly 28 KB.

<!-- action-docs-inputs source="action.yml" -->
## Inputs

| name | description | required | default |
| --- | --- | --- | --- |
| `workflow_url` | <p>The HTTP POST URL of a Microsoft Teams Workflows (Power Automate) flow using the 'When a Teams webhook request is received' trigger. Store it as a secret.</p> | `true` | `""` |
| `message` | <p>The message to send to Microsoft Teams</p> | `true` | `""` |
| `status` | <p>The status of the message; expect values from needs.<job_id>.result</p> | `true` | `""` |
<!-- action-docs-inputs source="action.yml" -->

<!-- action-docs-outputs source="action.yml" -->

<!-- action-docs-outputs source="action.yml" -->

<!-- action-docs-usage source="action.yml" project="gce-digital-marketing-infrastructure/ACTION-teams-notifier" version="v2.0.2" -->
## Usage

```yaml
- uses: gce-digital-marketing-infrastructure/ACTION-teams-notifier@v2.0.2
  with:
    workflow_url:
    # The HTTP POST URL of a Microsoft Teams Workflows (Power Automate) flow using the 'When a Teams webhook request is received' trigger. Store it as a secret.
    #
    # Required: true
    # Default: ""

    message:
    # The message to send to Microsoft Teams
    #
    # Required: true
    # Default: ""

    status:
    # The status of the message; expect values from needs.<job_id>.result
    #
    # Required: true
    # Default: ""
```
<!-- action-docs-usage source="action.yml" project="gce-digital-marketing-infrastructure/ACTION-teams-notifier" version="v2.0.2" -->

Here is what the MS teams Card will look like for success status:
![alt text](images/success.png)

Here is what the MS teams Card will look like for failure status:
![alt text](images/failure.png)

> NOTE: To update the readme, just run the `npm run prebuild` This script will lint the code, and update the readme with the docs for said action using the [action.yml](./action.yml) file and the name of the project and version from your [package.json](./package.json) file