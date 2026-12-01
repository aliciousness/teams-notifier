import * as core from '@actions/core';
import axios from 'axios';
import { buildAdaptiveCard } from './src/payload.js';
import process from 'process';

const MAX_ATTEMPTS = 3;
const BASE_RETRY_DELAY_MS = 1000;

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function retryDelayMs(response, attempt) {
  const retryAfter = Number(response?.headers?.['retry-after']);
  if (Number.isFinite(retryAfter) && retryAfter > 0) {
    return retryAfter * 1000;
  }
  return BASE_RETRY_DELAY_MS * 2 ** (attempt - 1);
}

function describeError(error) {
  if (error.response) {
    const body = typeof error.response.data === 'string'
      ? error.response.data
      : JSON.stringify(error.response.data);
    return `HTTP status: ${error.response.status}${body ? ` - ${body}` : ''}`;
  }
  return error.message;
}

async function postWithRetry(workflowUrl, payload) {
  for (let attempt = 1; ; attempt++) {
    try {
      return await axios.post(workflowUrl, payload, {
        headers: { 'Content-Type': 'application/json' },
      });
    } catch (error) {
      // Teams Workflows throttles bursts of requests with HTTP 429.
      if (error.response?.status !== 429 || attempt >= MAX_ATTEMPTS) {
        throw error;
      }
      const delay = retryDelayMs(error.response, attempt);
      core.warning(`Microsoft Teams throttled the request (HTTP 429). Retrying in ${delay}ms (attempt ${attempt + 1}/${MAX_ATTEMPTS}).`);
      await sleep(delay);
    }
  }
}

export async function run() {
  const workflowUrl = core.getInput('workflow_url');
  if (!workflowUrl) {
    const legacyUrl = core.getInput('webhook_url');
    if (legacyUrl) {
      core.setSecret(legacyUrl);
      core.setFailed(
        'The webhook_url input has been removed because Microsoft retired Office 365 Connector Incoming Webhooks. ' +
        "Create a Teams Workflows flow using the 'Send webhook alerts to a channel' template and pass its URL as workflow_url."
      );
    } else {
      core.setFailed('Input required and not supplied: workflow_url');
    }
    return;
  }
  // The workflow URL embeds a signature that grants post access, so keep it out of logs.
  core.setSecret(workflowUrl);
  const message = core.getInput('message', { required: true });
  core.debug(`Message: ${message}`);
  const status = core.getInput('status', { required: true });
  core.debug(`Status: ${status}`);

  try {
    const buildUrl = `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
    core.debug(`DEBUG Build URL: ${buildUrl}`);

    const payload = buildAdaptiveCard(status, message, buildUrl);
    core.debug(`DEBUG Payload: ${JSON.stringify(payload)}`);

    const result = await core.group('Sending message to Microsoft Teams', async () => {
      const response = await postWithRetry(workflowUrl, payload);
      core.debug(`DEBUG Response: ${JSON.stringify(response.data)}`);
      return response;
    });

    // Workflows respond with 202 Accepted once the flow run is queued.
    if (result.status >= 200 && result.status < 300) {
      core.info('Message sent successfully to Microsoft Teams');
    } else {
      core.setFailed(`Failed to send message. HTTP status: ${result.status}`);
    }
  } catch (error) {
    core.setFailed(`Error sending message: ${describeError(error)}`);
  }
}

run();
