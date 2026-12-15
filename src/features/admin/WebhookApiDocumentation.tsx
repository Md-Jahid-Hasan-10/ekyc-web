import { useTranslation } from '@/i18n';

/**
 * THE DOCUMENTATION THE BANK'S ENGINEERS READ.
 *
 * <p><strong>IT IS ON THE SAME PAGE AS THE CONFIGURATION, AND THAT IS WHERE IT BELONGS.</strong>
 * An administrator who is about to type their bank's URL is exactly the person who needs
 * to know what the platform will send there, how it is signed, and what the platform does
 * when the bank is down. The documentation is not a link to a separate PDF — it is the
 * same screen, because the two are used together.
 *
 * <p><strong>THE SIGNATURE IS DESCRIBED SO A BANK CAN VERIFY IT, NOT SO A BANK CAN
 * FORGE ONE.</strong> The verification recipe is written out in full — the exact bytes to
 * hash, the header to read, the constant-time comparison — because a bank that cannot
 * verify the signature cannot tell a delivery from the platform from a delivery from
 * anyone else, and the whole point of the secret is that it is a shared secret between two
 * systems and not a bearer token.
 *
 * <p><strong>AND THE EXAMPLES ARE THE REAL SHAPE.</strong> The payload below is the
 * document the worker actually sends, field for field — not an illustration of it. A
 * documentation page that shows a shape the platform does not send is worse than no
 * documentation, because the bank will code against it and reject every real delivery.
 */
export function WebhookApiDocumentation() {
  const { t } = useTranslation();

  return (
    <section className="card">
      <div className="card__body">
        <h2 className="card__title">{t('admin.webhook.docs.heading')}</h2>
        <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.intro')}</p>
      </div>

      <div className="card__body flex flex-col gap-6 border-t border-ink-200">
        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.triggerHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.triggerBody')}</p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.requestHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.requestBody')}</p>

          <ul className="mt-2 flex flex-col gap-1 text-sm text-ink-700">
            <li>
              <code className="font-mono text-xs">POST</code> —{' '}
              {t('admin.webhook.docs.requestMethod')}
            </li>
            <li>
              <code className="font-mono text-xs">Content-Type: application/json</code>
            </li>
            <li>
              <code className="font-mono text-xs">X-Webhook-Event</code> —{' '}
              {t('admin.webhook.docs.headerEvent')}
            </li>
            <li>
              <code className="font-mono text-xs">X-Webhook-Event-Id</code> —{' '}
              {t('admin.webhook.docs.headerEventId')}
            </li>
            <li>
              <code className="font-mono text-xs">X-Webhook-Timestamp</code> —{' '}
              {t('admin.webhook.docs.headerTimestamp')}
            </li>
            <li>
              <code className="font-mono text-xs">X-Webhook-Signature</code> —{' '}
              {t('admin.webhook.docs.headerSignature')}
            </li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.verifyHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.verifyBody')}</p>

          <ol className="mt-2 flex list-decimal flex-col gap-1 pl-5 text-sm text-ink-700">
            <li>{t('admin.webhook.docs.verifyStep1')}</li>
            <li>{t('admin.webhook.docs.verifyStep2')}</li>
            <li>{t('admin.webhook.docs.verifyStep3')}</li>
            <li>{t('admin.webhook.docs.verifyStep4')}</li>
          </ol>

          <pre className="mt-3 overflow-x-auto rounded-lg bg-ink-900 p-4 text-xs leading-relaxed text-ink-50">
{`# Python — the receiving side
import hmac, hashlib

expected = hmac.new(
    SECRET.encode("utf-8"),
    body,                      # the EXACT bytes received, not a re-serialisation
    hashlib.sha256,
).hexdigest()

if not hmac.compare_digest(expected, signature_header):
    raise ValueError("bad signature")

# and refuse a delivery that is outside the tolerance window
if abs(time.time() - int(timestamp_header)) > 300:
    raise ValueError("stale delivery")`}
          </pre>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.payloadHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.payloadBody')}</p>

          <pre className="mt-3 overflow-x-auto rounded-lg bg-ink-900 p-4 text-xs leading-relaxed text-ink-50">
{`{
  "event": "ekyc.accepted",
  "event_id": "3f2b...-...-...",
  "schema_version": "1.0",
  "timestamp": "2026-12-15T09:41:22Z",
  "client_id": "9a1c...-...-...",

  "applicationId": "6b0e...-...-...",
  "sessionId": "d41c...-...-...",
  "round": 1,
  "acceptanceStatus": "ACCEPTED",
  "acceptedBy": "e7a2...-...-...",
  "acceptedAt": "2026-12-15T09:41:20Z",
  "reasonCode": null,
  "customerReference": "REF-1042",
  "branchCode": "BR001",
  "branchDistrict": "Dhaka",
  "branchThana": "Dhanmondi",

  "completedSteps": ["PHONE_OTP", "NID"],
  "steps": {
    "PHONE_OTP": {
      "status": "COMPLETED",
      "required": true,
      "data": { "phoneNumber": "+8801..." }
    },
    "NID": {
      "status": "COMPLETED",
      "required": true,
      "data": { "nid": "1990...", "fullName": "..." }
    },
    "PASSPORT": {
      "status": "NOT_APPLICABLE",
      "required": false,
      "data": null
    },
    "FACE": {
      "status": "NOT_COMPLETED",
      "required": true,
      "data": null
    }
  }
}`}
          </pre>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.stepsHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.stepsBody')}</p>

          <ul className="mt-2 flex list-disc flex-col gap-1 pl-5 text-sm text-ink-700">
            <li>{t('admin.webhook.docs.stepCompleted')}</li>
            <li>{t('admin.webhook.docs.stepNotCompleted')}</li>
            <li>{t('admin.webhook.docs.stepNotApplicable')}</li>
          </ul>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.responseHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.responseBody')}</p>

          <pre className="mt-3 overflow-x-auto rounded-lg bg-ink-900 p-4 text-xs leading-relaxed text-ink-50">
{`HTTP/1.1 200 OK
Content-Type: application/json

{ "received": true }`}
          </pre>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.retryHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.retryBody')}</p>
        </div>

        <div>
          <h3 className="text-sm font-semibold text-ink-900">
            {t('admin.webhook.docs.idempotencyHeading')}
          </h3>
          <p className="mt-1 text-sm text-ink-600">{t('admin.webhook.docs.idempotencyBody')}</p>
        </div>
      </div>
    </section>
  );
}

export default WebhookApiDocumentation;
