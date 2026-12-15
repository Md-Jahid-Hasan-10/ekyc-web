import { useEffect, useState } from 'react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslation } from '@/i18n';
import {
  getWebhookConfig,
  getWebhookDeliveries,
  retryWebhookDelivery,
  rotateWebhookSecret,
  saveWebhookConfig,
  type WebhookDelivery,
} from '@/features/admin/webhookApi';
import { ErrorNotice } from '@/components/ErrorNotice';
import { ApiError } from '@/api/client';
import { WebhookApiDocumentation } from '@/features/admin/WebhookApiDocumentation';

/**
 * THE TENANT ADMINISTRATOR'S WEBHOOK CONFIGURATION.
 *
 * <p><strong>THIS PAGE TELLS THE BANK WHERE ITS CUSTOMERS' VERDICTS GO.</strong> It is the
 * one surface on which the platform is told to send a named customer's personal data to a
 * third party's server, so every control here is written down in the API documentation
 * underneath it — the bank needs to know what it is about to receive, and the administrator
 * needs to know what they are promising.
 *
 * <p><strong>THE SECRET IS WRITTEN ONCE AND NEVER READ BACK.</strong> The configuration
 * says whether a secret exists; the API never returns one. The one exception is the
 * rotation, which hands the new secret over once — because the bank has to be given it,
 * and the platform will not show it a second time. So the secret field starts empty every
 * time the page loads, and the page says so rather than showing a row of dots that look
 * like a secret and are not one.
 *
 * <p><strong>THE DELIVERY LOG SHOWS WHAT HAPPENED, AND NEVER WHAT WAS SENT.</strong> The
 * log lists the event id, the status, the attempt count, the HTTP status and the error —
 * and no payload and no secret, because the payload is the customer's personal data and a
 * log that carried it would be a second copy of the customer database.
 *
 * <p><strong>THE MANUAL RETRY IS A REQUEST TO THE WORKER, NOT A CALL FROM THIS BROWSER.</strong>
 * The administrator's tab being open has nothing to do with whether the delivery happens.
 */

/**
 * The server's codes for a URL the platform will not deliver to.
 *
 * <p><strong>EVERY ONE OF THEM IS ABOUT THE ADDRESS, NOT ABOUT THE SYNTAX.</strong> The
 * guard refuses a URL that names a loopback address, a private network, the cloud's own
 * metadata service, or a name that resolves to one of those — and it refuses a plain-HTTP
 * URL in production. The page explains them in the bank's terms rather than echoing the
 * code, because an administrator who typed their own bank's hostname needs to be told what
 * about it the platform objected to.
 */
const URL_REFUSED_CODES = [
  'WEBHOOK_URL_REQUIRED',
  'WEBHOOK_URL_MALFORMED',
  'WEBHOOK_URL_SCHEME_UNSUPPORTED',
  'WEBHOOK_URL_HTTPS_REQUIRED',
  'WEBHOOK_URL_USER_INFO_UNSUPPORTED',
  'WEBHOOK_URL_INTERNAL_HOST',
  'WEBHOOK_URL_HOST_UNRESOLVED',
  'WEBHOOK_URL_METADATA_ADDRESS',
  'WEBHOOK_URL_LOOPBACK',
  'WEBHOOK_URL_LINK_LOCAL',
  'WEBHOOK_URL_PRIVATE_NETWORK',
  'WEBHOOK_URL_MULTICAST',
  'WEBHOOK_URL_RESERVED',
];

/**
 * The server's code for a blank secret.
 */
const SECRET_REQUIRED_CODE = 'client.webhook_secret_required';

/**
 * The server's code for a tenant with nothing to rotate.
 */
const NOT_CONFIGURED_CODE = 'client.webhook_not_configured';

/**
 * How many delivery rows the log shows at a time.
 */
const PAGE_SIZE = 50;

export function WebhookConfigPage() {
  const { t } = useTranslation();
  const queryClient = useQueryClient();

  /**
   * The draft of the URL.
   *
   * <p><strong>IT FOLLOWS THE SERVER UNTIL THE ADMINISTRATOR TOUCHES IT.</strong> A draft
   * seeded from an empty field would erase the saved URL every time the query re-runs.
   */
  const [url, setUrl] = useState<string | null>(null);

  /**
   * Whether the webhook is switched on, in the draft.
   */
  const [enabled, setEnabled] = useState(false);

  /**
   * The new secret, if the administrator typed one.
   *
   * <p><strong>IT IS NEVER SEEDED FROM THE SERVER, BECAUSE THE SERVER DOES NOT SEND
   * ONE.</strong> An empty field here means "leave the secret alone", which is what a
   * field the platform cannot fill should mean.
   */
  const [secret, setSecret] = useState('');

  /**
   * The secret the rotation produced, shown once.
   */
  const [rotatedSecret, setRotatedSecret] = useState<string | null>(null);

  /**
   * Whether the save has succeeded.
   */
  const [saved, setSaved] = useState(false);

  /**
   * Which page of the delivery log is showing.
   */
  const [offset, setOffset] = useState(0);

  const config = useQuery({
    queryKey: ['tenant', 'webhook', 'config'],
    queryFn: () => getWebhookConfig(),
  });

  const deliveries = useQuery({
    queryKey: ['tenant', 'webhook', 'deliveries', offset],
    queryFn: () => getWebhookDeliveries(PAGE_SIZE, offset),
  });

  /**
   * The draft follows the server, until the administrator touches a control.
   */
  useEffect(() => {
    if (config.data === undefined) {
      return;
    }
    setUrl(config.data.url ?? '');
    setEnabled(config.data.enabled);
  }, [config.data]);

  const save = useMutation({
    mutationFn: () =>
      saveWebhookConfig({
        enabled,
        url: url === null || url.trim() === '' ? null : url.trim(),
        // AN EMPTY SECRET MEANS "LEAVE IT ALONE". Sending an empty string would tell the
        // server to erase the tenant's secret, and every delivery after that would be
        // signed with nothing.
        secret: secret.trim() === '' ? null : secret.trim(),
      }),
    onSuccess: (result) => {
      queryClient.setQueryData(['tenant', 'webhook', 'config'], result);
      setSecret('');
      setSaved(true);
    },
  });

  const rotate = useMutation({
    mutationFn: () => rotateWebhookSecret(),
    onSuccess: (result) => {
      setRotatedSecret(result.secret);
      // THE CONFIGURATION IS RE-READ, BECAUSE THE ROTATION CHANGED WHAT IT SAYS. The
      // stored secret is still there — the bank has simply not been given the new one
      // yet, so the deliveries signed with it will not verify against the bank's new
      // verifier until the bank swaps it.
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'webhook', 'config'] });
    },
  });

  const retry = useMutation({
    mutationFn: (deliveryId: string) => retryWebhookDelivery(deliveryId),
    onSuccess: () => {
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'webhook', 'deliveries'] });
      void queryClient.invalidateQueries({ queryKey: ['tenant', 'webhook', 'config'] });
    },
  });

  /**
   * The refusal the server sent, if it sent one this page knows how to explain.
   *
   * <p><strong>THE SERVER'S OWN WORDS ARE NOT SHOWN, BECAUSE THEY ARE NOT IN THE
   * BANK'S LANGUAGE.</strong> The API's message is an English sentence for a developer
   * reading a log; this page is a bank administrator's screen, and it says what to do
   * about it.
   */
  function refusalFor(error: unknown): string | null {
    if (!(error instanceof ApiError)) {
      return null;
    }

    if (URL_REFUSED_CODES.includes(error.code)) {
      return t('admin.webhook.urlRefused');
    }

    if (error.is(SECRET_REQUIRED_CODE)) {
      return t('admin.webhook.secretInvalid');
    }

    if (error.is(NOT_CONFIGURED_CODE)) {
      return t('admin.webhook.notConfigured');
    }

    return null;
  }

  const refusal = refusalFor(save.error) ?? refusalFor(rotate.error);

  return (
    <div className="mt-6 flex flex-col gap-6">
      {saved ? (
        <div className="notice notice--success" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.webhook.saved')}</p>
            <p className="notice__body">{t('admin.webhook.savedBody')}</p>
          </div>
        </div>
      ) : null}

      {rotatedSecret !== null ? (
        <div className="notice notice--warning" role="status">
          <div className="flex-1">
            <p className="notice__title">{t('admin.webhook.rotated')}</p>
            <p className="notice__body">{t('admin.webhook.rotatedBody')}</p>
            <p className="mt-2 break-all rounded bg-white px-3 py-2 font-mono text-sm text-ink-900">
              {rotatedSecret}
            </p>
          </div>
        </div>
      ) : null}

      {config.error ? (
        <ErrorNotice
          error={config.error}
          title={t('admin.webhook.loadFailed')}
          onRetry={() => void config.refetch()}
        />
      ) : null}

      {refusal !== null ? (
        <div className="notice notice--danger" role="alert" aria-live="assertive">
          <div className="flex-1">
            <p className="notice__title">{t('admin.webhook.saveFailed')}</p>
            <p className="notice__body">{refusal}</p>
          </div>
        </div>
      ) : save.error !== null && save.error !== undefined && refusal === null ? (
        <ErrorNotice error={save.error} title={t('admin.webhook.saveFailed')} />
      ) : null}

      {rotate.error !== null && rotate.error !== undefined && refusal === null ? (
        <ErrorNotice error={rotate.error} title={t('admin.webhook.rotateFailed')} />
      ) : null}

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.webhook.heading')}</h2>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.intro')}</p>
        </div>

        {/*
          THE FORM IS A NARROW COLUMN, AND THE REST OF THE CARD IS NOT.

          <p><strong>WHY THE FIELDS DO NOT SPAN THE CARD.</strong> A webhook URL is a
          short, readable string — one path on one host. An input 780 pixels wide for
          it is a target the administrator has to hunt across with the mouse, and a
          secret field that wide shows more dots than the secret it holds. The app's own
          convention for a single-purpose form is a narrow card ({@code max-w-md} on the
          sign-in page), so the fields take that measure.

          <p><strong>AND WHY ONLY THE FORM IS NARROWED.</strong> The delivery log is a
          table of eight columns, and the summary beside it is a set of figures — both
          need the width, and narrowing them would make them worse. So the constraint
          wraps the two fields and the toggle, and nothing else.
        */}
        <div className="card__body flex flex-col gap-4 border-t border-ink-200">
          <div className="flex max-w-xl flex-col gap-5">
            <label className="field__checkbox">
              <input
                type="checkbox"
                className="h-5 w-5 shrink-0 rounded border-ink-300 accent-brand-600"
                checked={enabled}
                disabled={config.data === undefined}
                onChange={(event) => {
                  setSaved(false);
                  setEnabled(event.target.checked);
                }}
              />
              <span className="flex-1">
                <span className="block font-medium text-ink-900">
                  {t('admin.webhook.enableLabel')}
                </span>
                <span className="mt-0.5 block text-sm text-ink-600">
                  {t('admin.webhook.enableNote')}
                </span>
              </span>
            </label>

            <div className="field">
              <label className="field__label" htmlFor="webhook-url">
                {t('admin.webhook.urlLabel')}
              </label>
              <input
                id="webhook-url"
                type="url"
                className="field__control"
                placeholder="https://api.your-bank.example/eKYC/events"
                value={url ?? ''}
                disabled={config.data === undefined}
                onChange={(event) => {
                  setSaved(false);
                  setUrl(event.target.value);
                }}
              />
              <p className="field__note">{t('admin.webhook.urlNote')}</p>
            </div>

            <div className="field">
              <label className="field__label" htmlFor="webhook-secret">
                {t('admin.webhook.secretLabel')}
              </label>
              <input
                id="webhook-secret"
                type="password"
                autoComplete="new-password"
                className="field__control"
                placeholder={t('admin.webhook.secretPlaceholder')}
                value={secret}
                disabled={config.data === undefined}
                onChange={(event) => {
                  setSaved(false);
                  setSecret(event.target.value);
                }}
              />
              <p className="field__note">{t('admin.webhook.secretNote')}</p>
              {config.data?.secretConfigured ? (
                <p className="field__note">{t('admin.webhook.secretConfigured')}</p>
              ) : null}
            </div>
          </div>
        </div>

        <div className="card__body flex flex-wrap items-center gap-3 border-t border-ink-200">
          <button
            type="button"
            className="btn btn--primary"
            disabled={save.isPending || config.data === undefined}
            onClick={() => save.mutate()}
          >
            {save.isPending ? t('app.loading') : t('admin.webhook.save')}
          </button>

          <button
            type="button"
            className="btn btn--secondary"
            disabled={rotate.isPending || config.data === undefined}
            onClick={() => rotate.mutate()}
          >
            {rotate.isPending ? t('app.loading') : t('admin.webhook.rotate')}
          </button>

          <p className="text-sm text-ink-600">{t('admin.webhook.saveNote')}</p>
        </div>
      </section>

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.webhook.statusHeading')}</h2>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.statusIntro')}</p>
        </div>

        <dl className="card__body grid gap-4 border-t border-ink-200 sm:grid-cols-2">
          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
              {t('admin.webhook.lastSuccess')}
            </dt>
            <dd className="mt-1 text-sm text-ink-900">
              {config.data?.lastSuccessAt
                ? new Date(config.data.lastSuccessAt).toLocaleString()
                : t('admin.webhook.never')}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
              {t('admin.webhook.lastFailure')}
            </dt>
            <dd className="mt-1 text-sm text-ink-900">
              {config.data?.lastFailureAt
                ? new Date(config.data.lastFailureAt).toLocaleString()
                : t('admin.webhook.never')}
            </dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
              {t('admin.webhook.successCount')}
            </dt>
            <dd className="mt-1 text-sm text-ink-900">{config.data?.successCount ?? 0}</dd>
          </div>

          <div>
            <dt className="text-xs font-medium uppercase tracking-wide text-ink-500">
              {t('admin.webhook.failureCount')}
            </dt>
            <dd className="mt-1 text-sm text-ink-900">{config.data?.failureCount ?? 0}</dd>
          </div>
        </dl>
      </section>

      <section className="card">
        <div className="card__body">
          <h2 className="card__title">{t('admin.webhook.logHeading')}</h2>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.logIntro')}</p>
        </div>

        {deliveries.error ? (
          <div className="card__body border-t border-ink-200">
            <ErrorNotice
              error={deliveries.error}
              title={t('admin.webhook.logLoadFailed')}
              onRetry={() => void deliveries.refetch()}
            />
          </div>
        ) : null}

        {deliveries.data !== undefined && deliveries.data.deliveries.length === 0 ? (
          <div className="card__body border-t border-ink-200">
            <p className="text-sm text-ink-600">{t('admin.webhook.logEmpty')}</p>
          </div>
        ) : null}

        {deliveries.data !== undefined && deliveries.data.deliveries.length > 0 ? (
          <div className="card__body overflow-x-auto border-t border-ink-200">
            <table className="w-full text-left text-sm">
              <thead>
                <tr className="border-b border-ink-200 text-xs uppercase tracking-wide text-ink-500">
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logEventId')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logStatus')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logAttempts')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logLastAttempt')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logHttpStatus')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logNextRetry')}
                  </th>
                  <th scope="col" className="py-2 pr-3">
                    {t('admin.webhook.logError')}
                  </th>
                  <th scope="col" className="py-2">
                    <span className="sr-only">{t('admin.webhook.logActions')}</span>
                  </th>
                </tr>
              </thead>
              <tbody>
                {deliveries.data.deliveries.map((delivery) => (
                  <DeliveryRow
                    key={delivery.id}
                    delivery={delivery}
                    retrying={retry.isPending && retry.variables === delivery.id}
                    onRetry={() => retry.mutate(delivery.id)}
                  />
                ))}
              </tbody>
            </table>
          </div>
        ) : null}

        {deliveries.data !== undefined && deliveries.data.deliveries.length > 0 ? (
          <div className="card__body flex items-center gap-3 border-t border-ink-200">
            <button
              type="button"
              className="btn btn--secondary"
              disabled={offset === 0}
              onClick={() => setOffset(Math.max(0, offset - PAGE_SIZE))}
            >
              {t('admin.webhook.previous')}
            </button>
            <button
              type="button"
              className="btn btn--secondary"
              disabled={deliveries.data.deliveries.length < PAGE_SIZE}
              onClick={() => setOffset(offset + PAGE_SIZE)}
            >
              {t('admin.webhook.next')}
            </button>
          </div>
        ) : null}
      </section>

      <WebhookApiDocumentation />
    </div>
  );
}

/**
 * One row of the delivery log.
 *
 * <p><strong>THE RETRY BUTTON IS ONLY FOR A DELIVERY THAT HAS NOT BEEN ACCEPTED.</strong> A
 * delivery the bank accepted is not retried — retrying it would send the bank the same
 * verdict a second time, and a bank that acts on both opens two accounts.
 */
function DeliveryRow({
  delivery,
  retrying,
  onRetry,
}: {
  delivery: WebhookDelivery;
  retrying: boolean;
  onRetry: () => void;
}) {
  const { t } = useTranslation();

  const delivered = delivery.status === 'DELIVERED';

  return (
    <tr className="border-b border-ink-100 align-top">
      <td className="py-2 pr-3">
        <span className="block font-mono text-xs text-ink-900">{delivery.eventId}</span>
        <span className="block text-xs text-ink-500">{delivery.eventType}</span>
      </td>
      <td className="py-2 pr-3">
        <span
          className={`badge ${delivered ? 'badge--brand' : delivery.status === 'FAILED' ? 'badge--danger' : 'badge--neutral'}`}
        >
          {t(`admin.webhook.status.${delivery.status}`)}
        </span>
      </td>
      <td className="py-2 pr-3">{delivery.attemptCount}</td>
      <td className="py-2 pr-3">
        {delivery.lastAttemptAt
          ? new Date(delivery.lastAttemptAt).toLocaleString()
          : t('admin.webhook.never')}
      </td>
      <td className="py-2 pr-3">{delivery.httpStatus ?? t('admin.webhook.none')}</td>
      <td className="py-2 pr-3">
        {delivery.nextAttemptAt
          ? new Date(delivery.nextAttemptAt).toLocaleString()
          : t('admin.webhook.none')}
      </td>
      <td className="max-w-xs py-2 pr-3 text-xs text-ink-600">
        {delivery.error ?? t('admin.webhook.none')}
      </td>
      <td className="py-2">
        {!delivered ? (
          <button
            type="button"
            className="btn btn--secondary"
            disabled={retrying}
            onClick={onRetry}
          >
            {retrying ? t('app.loading') : t('admin.webhook.retry')}
          </button>
        ) : null}
      </td>
    </tr>
  );
}

export default WebhookConfigPage;
