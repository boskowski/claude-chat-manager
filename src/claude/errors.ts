export class ClaudeAuthError extends Error {
  readonly status?: number;
  readonly isCloudflareChallenge: boolean;

  constructor(
    message: string,
    options?: { status?: number; isCloudflareChallenge?: boolean },
  ) {
    super(message);
    this.name = 'ClaudeAuthError';
    this.status = options?.status;
    this.isCloudflareChallenge = options?.isCloudflareChallenge ?? false;
  }
}

export class ClaudeApiError extends Error {
  readonly status?: number;
  readonly retryable: boolean;
  readonly notFound: boolean;

  constructor(
    message: string,
    options?: { status?: number; retryable?: boolean; notFound?: boolean },
  ) {
    super(message);
    this.name = 'ClaudeApiError';
    this.status = options?.status;
    this.retryable = options?.retryable ?? false;
    this.notFound = options?.notFound ?? false;
  }
}
