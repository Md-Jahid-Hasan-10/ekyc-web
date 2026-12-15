import { apiRequest, type RequestOptions } from '@/api/client';

/**
 * The tenant administrator's webhook configuration — the API.
 *
 * <p><strong>THE TENANT IS NEVER A PARAMETER ON ANY CALL HERE.</strong> The tenant comes
 * from the staff JWT's claim. A caller that could name its own tenant could redirect
 * another bank's customer records to an endpoint that bank never chose — so the
 * tenant-scoped endpoints take no tenant at all, and the route family is
 * {@code /dashboard/v1/settings/webhook}.
 *
 * <p><strong>NO RESPONSE FROM THIS FAMILY CARRIES THE SECRET.</strong> The configuration
 * says whether a secret is configured; the rotation route returns a new one exactly once,
 * and nothing else returns one. That is why {@link WebhookConfig.secretConfigured} is a
 * boolean and not a masked string the page could be tempted to echo.
 */

/**
 * The tenant's webhook configuration.
 */
export interface WebhookConfig {
  /** Whether the platform will deliver to this tenant at all. */
  enabled: boolean;
  /** The tenant's webhook URL, or null when none is configured. */
  url: string | null;
  /** The endpoint's identifier, or null. */
  endpointId: string | null;
  /** The endpoint's own status, or null. */
  endpointStatus: string | null;
  /**
   * Whether a signing secret is configured.
   *
   * <p><strong>A BOOLEAN, AND NOT A MASKED SECRET.</strong> The API does not return the
   * secret at all — not even masked — so the page can say "a secret is configured" without
   * ever holding the value. A masked string in a response is a secret in a response, and a
   * secret in a response is a secret in a browser's network tab.
   */
  secretConfigured: boolean;
  /** The event the endpoint is subscribed to. */
  subscribedEvent: string;
  /** When a delivery last succeeded, or null. */
  lastSuccessAt: string | null;
  /** When a delivery last failed, or null. */
  lastFailureAt: string | null;
  /** How many deliveries have succeeded. */
  successCount: number | null;
  /** How many deliveries have failed. */
  failureCount: number | null;
}

/**
 * A rotated signing secret.
 *
 * <p><strong>THE SECRET IS IN HERE EXACTLY ONCE.</strong> The platform stores a hash and
 * an encrypted copy, and it will not show the secret again — so the administrator must
 * hand it to the bank, and the bank must swap its verifier before the next delivery is
 * signed.
 */
export interface WebhookSecretRotation {
  /** The new secret. */
  secret: string;
  /** The masked form, for the administrator's own confirmation. */
  mask: string;
  /** When it was rotated. */
  rotatedAt: string;
}

/**
 * A delivery's status.
 *
 * <p><strong>THE FOUR THE SERVER CAN WRITE, AND NO MORE.</strong> The database's own
 * check constraint on the delivery log admits exactly these four — {@code PENDING},
 * {@code PROCESSING}, {@code DELIVERED} and {@code FAILED} — so naming them here keeps
 * the page's label lookup total: every status the server can send has a label, and a
 * status nobody has invented cannot slip in.
 */
export type WebhookDeliveryStatus = 'PENDING' | 'PROCESSING' | 'DELIVERED' | 'FAILED';

/**
 * One delivery, as the delivery log shows it.
 *
 * <p><strong>THERE IS NO PAYLOAD HERE, AND THERE IS NO SECRET.</strong> The payload is the
 * customer's personal data, and a log that listed deliveries with their payloads would be a
 * copy of the customer database sitting in a table nobody thinks about. The log carries
 * the facts an operator needs — was the bank told, how many attempts, what did it answer —
 * and nothing else.
 */
export interface WebhookDelivery {
  /** The log row's identifier. */
  id: string;
  /** The platform event's id — the idempotency key the bank dedupes on. */
  eventId: string;
  /** The event's type. */
  eventType: string;
  /** Where the delivery has got to. */
  status: WebhookDeliveryStatus;
  /** How many attempts have been made. */
  attemptCount: number;
  /** When the last attempt was made, or null. */
  lastAttemptAt: string | null;
  /** When the next attempt is due, or null. */
  nextAttemptAt: string | null;
  /** The status code the bank returned, or null. */
  httpStatus: number | null;
  /** What went wrong, or null. */
  error: string | null;
  /** Where it went. */
  endpointUrl: string | null;
  /** The correlation id, or null. */
  correlationId: string | null;
  /** When the row was created. */
  createdAt: string;
  /** When the row was last written. */
  updatedAt: string;
}

/**
 * A page of the delivery log.
 */
export interface WebhookDeliveryLog {
  /** The deliveries, most recent first. */
  deliveries: WebhookDelivery[];
  /** The page size that was asked for. */
  limit: number;
  /** The offset that was asked for. */
  offset: number;
}

/**
 * The configuration to save.
 */
export interface SaveWebhookConfigRequest {
  /** Whether the platform will deliver to this tenant. */
  enabled: boolean;
  /** The tenant's webhook URL. */
  url: string | null;
  /**
   * A new signing secret, or null to leave the current one alone.
   *
   * <p><strong>NULL MEANS "LEAVE IT", AND NOT "CLEAR IT".</strong> The API never returns
   * the stored secret, so a save that carried an empty secret would have to mean "erase
   * it" — and a save that accidentally sent an empty string would silently erase the
   * tenant's signing secret, and every delivery after it would be signed with nothing.
   * Rotation is its own route, and it is explicit.
   */
  secret?: string | null;
}

/**
 * Reads the calling tenant's webhook configuration.
 */
export async function getWebhookConfig(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<WebhookConfig> {
  return apiRequest<WebhookConfig>({
    ...options,
    path: '/dashboard/v1/settings/webhook',
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Saves the calling tenant's webhook configuration.
 */
export async function saveWebhookConfig(
  payload: SaveWebhookConfigRequest,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<WebhookConfig> {
  return apiRequest<WebhookConfig>({
    ...options,
    path: '/dashboard/v1/settings/webhook',
    method: 'PUT',
    body: payload,
    auth: 'staff',
  });
}

/**
 * Rotates the calling tenant's signing secret.
 *
 * <p><strong>THE NEW SECRET IS IN THE RESPONSE EXACTLY ONCE.</strong> The administrator
 * must give it to the bank, and the bank must swap its verifier before the next delivery
 * is signed — a bank still verifying with the old secret rejects every delivery.
 */
export async function rotateWebhookSecret(
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<WebhookSecretRotation> {
  return apiRequest<WebhookSecretRotation>({
    ...options,
    path: '/dashboard/v1/settings/webhook/secret/rotate',
    method: 'POST',
    auth: 'staff',
  });
}

/**
 * Reads the calling tenant's delivery log.
 *
 * @param limit  how many rows to read
 * @param offset how many rows to skip
 */
export async function getWebhookDeliveries(
  limit = 50,
  offset = 0,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<WebhookDeliveryLog> {
  return apiRequest<WebhookDeliveryLog>({
    ...options,
    path: `/dashboard/v1/settings/webhook/deliveries?limit=${limit}&offset=${offset}`,
    method: 'GET',
    auth: 'staff',
  });
}

/**
 * Queues a failed delivery for another attempt.
 *
 * <p><strong>THE BROWSER IS NOT INVOLVED IN THE DELIVERY.</strong> The retry is handed to
 * the worker, which makes the call from its own credentials on its next sweep — so the
 * delivery happens whether or not this browser is still open.
 *
 * @param deliveryId the delivery to retry
 */
export async function retryWebhookDelivery(
  deliveryId: string,
  options: Partial<Omit<RequestOptions, 'path' | 'method' | 'body'>> = {},
): Promise<WebhookDelivery> {
  return apiRequest<WebhookDelivery>({
    ...options,
    path: `/dashboard/v1/settings/webhook/deliveries/${deliveryId}/retry`,
    method: 'POST',
    auth: 'staff',
  });
}
