import { vi, describe, test, expect, beforeEach, afterEach } from 'vitest';
import process from 'process';

vi.mock('@actions/core', () => ({
  getInput: vi.fn(),
  setSecret: vi.fn(),
  debug: vi.fn(),
  info: vi.fn(),
  warning: vi.fn(),
  setFailed: vi.fn(),
  group: vi.fn((name, fn) => fn()),
}));

vi.mock('axios', () => ({
  default: { post: vi.fn() },
}));

vi.mock('../src/payload.js', () => ({
  buildAdaptiveCard: vi.fn(),
}));

const { default: axios } = await import('axios');
const core = await import('@actions/core');
const { buildAdaptiveCard } = await import('../src/payload.js');
const { run } = await import('../index.js');

const httpError = (status, data = {}, headers = {}) =>
  Object.assign(new Error(`Request failed with status code ${status}`), {
    response: { status, data, headers },
  });

const defaultInputs = {
  workflow_url: 'https://example.com/workflow',
  message: 'Test message',
  status: 'success',
};

const useInputs = (inputs) => {
  core.getInput.mockImplementation((name) => inputs[name] ?? '');
};

describe('index.js', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    useInputs(defaultInputs);
    buildAdaptiveCard.mockReturnValue({});
  });

  afterEach(() => {
    vi.useRealTimers();
  });

  test('should retrieve inputs and mask the workflow URL', async () => {
    axios.post.mockResolvedValue({ status: 202, data: '' });

    await run();

    expect(core.getInput).toHaveBeenCalledWith('workflow_url');
    expect(core.getInput).toHaveBeenCalledWith('message', { required: true });
    expect(core.getInput).toHaveBeenCalledWith('status', { required: true });
    expect(core.setSecret).toHaveBeenCalledWith('https://example.com/workflow');
  });

  test('should fail when workflow_url is missing', async () => {
    useInputs({ ...defaultInputs, workflow_url: '' });

    await run();

    expect(axios.post).not.toHaveBeenCalled();
    expect(core.setFailed).toHaveBeenCalledWith('Input required and not supplied: workflow_url');
  });

  test('should explain migration when only the removed webhook_url input is set', async () => {
    useInputs({ ...defaultInputs, workflow_url: '', webhook_url: 'https://example.webhook.office.com/webhookb2/abc' });

    await run();

    expect(axios.post).not.toHaveBeenCalled();
    expect(core.setSecret).toHaveBeenCalledWith('https://example.webhook.office.com/webhookb2/abc');
    expect(core.setFailed).toHaveBeenCalledWith(expect.stringContaining('pass its URL as workflow_url'));
  });

  test('should generate correct payload', async () => {
    const buildUrl = `https://github.com/${process.env.GITHUB_REPOSITORY}/actions/runs/${process.env.GITHUB_RUN_ID}`;
    axios.post.mockResolvedValue({ status: 202, data: '' });

    await run();

    expect(buildAdaptiveCard).toHaveBeenCalledWith('success', 'Test message', buildUrl);
  });

  test('should send POST request with correct payload', async () => {
    const payload = { type: 'message' };
    buildAdaptiveCard.mockReturnValue(payload);
    axios.post.mockResolvedValue({ status: 202, data: '' });

    await run();

    expect(axios.post).toHaveBeenCalledWith('https://example.com/workflow', payload, {
      headers: { 'Content-Type': 'application/json' },
    });
  });

  test.each([200, 202])('should treat HTTP %i as success', async (status) => {
    axios.post.mockResolvedValue({ status, data: '' });

    await run();

    expect(core.info).toHaveBeenCalledWith('Message sent successfully to Microsoft Teams');
    expect(core.setFailed).not.toHaveBeenCalled();
  });

  test('should report HTTP error status and body', async () => {
    axios.post.mockRejectedValue(httpError(401, { error: { code: 'DirectApiAuthorizationRequired' } }));

    await run();

    expect(core.setFailed).toHaveBeenCalledWith(
      'Error sending message: HTTP status: 401 - {"error":{"code":"DirectApiAuthorizationRequired"}}'
    );
  });

  test('should handle network errors', async () => {
    axios.post.mockRejectedValue(new Error('Network error'));

    await run();

    expect(core.setFailed).toHaveBeenCalledWith('Error sending message: Network error');
  });

  test('should fail when the payload cannot be built', async () => {
    buildAdaptiveCard.mockImplementation(() => {
      throw new Error('Invalid status.');
    });

    await run();

    expect(axios.post).not.toHaveBeenCalled();
    expect(core.setFailed).toHaveBeenCalledWith('Error sending message: Invalid status.');
  });

  test('should retry when throttled and then succeed', async () => {
    vi.useFakeTimers();
    axios.post
      .mockRejectedValueOnce(httpError(429, '', { 'retry-after': '2' }))
      .mockResolvedValueOnce({ status: 202, data: '' });

    const pending = run();
    await vi.runAllTimersAsync();
    await pending;

    expect(axios.post).toHaveBeenCalledTimes(2);
    expect(core.warning).toHaveBeenCalledWith(expect.stringContaining('Retrying in 2000ms'));
    expect(core.info).toHaveBeenCalledWith('Message sent successfully to Microsoft Teams');
  });

  test('should fail after exhausting throttling retries', async () => {
    vi.useFakeTimers();
    axios.post.mockRejectedValue(httpError(429, ''));

    const pending = run();
    await vi.runAllTimersAsync();
    await pending;

    expect(axios.post).toHaveBeenCalledTimes(3);
    expect(core.setFailed).toHaveBeenCalledWith('Error sending message: HTTP status: 429');
  });
});
