import { useState } from 'react';
import { useTranslation } from '@/i18n';
import { translateErrorCode } from '@/i18n/errorMessages';
import { useContinueJourney } from '@/hooks/useContinueJourney';
import type { ResumeBankChoice } from '@/api/verifyApi';
import { ApiError } from '@/api/client';
import { clearPendingResumePhone, setPendingResumePhone } from './resumePhone';

/**
 * The resume steps — the "come back later" path.
 *
 * <p><strong>Why this exists at all.</strong> A customer's session expires when they take
 * too long, when their network drops, or when they close the tab. The alternatives are
 * "log in again" — which they cannot, because they never logged in — and "start over",
 * which throws away the work they have already done. The resume path is the answer, and
 * it works on the phone number the bank already knows.
 *
 * <p><strong>WHY THERE IS ONE WAY IN, AND NOT THREE.</strong> The panel used to offer a
 * resume LINK ("Continue your verification"), an OTP on its own ("Verification code"), and
 * a phone number plus an OTP ("Resume application"). Measured against the running API,
 * the first two never worked: the client sent {@code {phone}} and {@code {otp}} to
 * {@code POST /verify/v1/resume}, and the server wants {@code {phoneNumber}} — so both
 * answers 400 with "phoneNumber is required". The OTP path was also pointed at a route
 * the server does not have; the server's own OTP route is
 * {@code POST /verify/v1/resume/verify}, and nothing called it.
 *
 * <p>So the two dead options were removed rather than repaired. The third one works, and
 * it works for the reason the others did not: it calls the routes the server actually
 * has ({@code /verify/v1/resume/continue/code} and {@code /verify/v1/resume/continue}),
 * and it sends the field names the server wants.
 *
 * <p><strong>AND THE HANDOFF LINK IS NOT THIS PANEL.</strong> The bank's handoff URL
 * ({@code /flow/{sessionId}?code=...}) is a different route — see
 * {@code HandoffPage} — and it is untouched by this change.
 *
 * <p><strong>WHY THE PATH IS TWO SCREENS AND NOT ONE FORM WITH BOTH FIELDS.</strong> The
 * code does not exist until the platform has sent it, and the platform sends it only when
 * the customer gives the number. So the number comes first, on its own screen; the code is
 * asked for on the next one. A single form with both fields would let a customer type a
 * code nobody sent them — and then refuse it, and tell them it was wrong, when the real
 * problem was that it had never been sent. The two screens are
 * {@link ResumePhoneStep} and {@link ResumeOtpStep}.
 *
 * <p><strong>AND THE BANK'S CHOICE IS ON THE SECOND SCREEN, NOT THE FIRST.</strong> A
 * number can have an unfinished application in more than one bank, and the customer picks
 * the bank. The list is fetched after the code is accepted — the code is the proof that
 * the number is the customer's, and a number's banks are the number's business — so the
 * choice cannot be offered until the customer is on the screen that asks for the code.
 */

/**
 * The first screen: the phone number, and the button that sends the code.
 *
 * <p><strong>WHY THE CODE IS SENT BY ITS OWN BUTTON AND NOT BY THE RESUME BUTTON.</strong>
 * The customer is going to press ONE button, and asking for the code behind it — silently,
 * on the first press — would make them wait for an SMS they did not ask for, and would
 * make the button do two things. So the send is its own action, and the customer decides
 * when it happens.
 *
 * <p><strong>AND WHY THIS SCREEN DOES NOT RESUME ANYTHING.</strong> There is no journey
 * to pick up until the code has been verified, and the code cannot be verified until it
 * has been sent. So this screen's only outcome is "the code has been sent", and the
 * customer is handed to the next screen — where the journey is picked up.
 *
 * @param onCodeSent called once the code has been sent, with the number it went to
 */
export function ResumePhoneStep({
  onCodeSent,
}: {
  onCodeSent?: (phone: string) => void;
}) {
  const { t } = useTranslation();
  const { requestCode, isRequestingCode } = useContinueJourney();

  const [phone, setPhone] = useState('');
  const [error, setError] = useState<string | null>(null);

  /**
   * Sends the code to the number the customer typed.
   *
   * <p><strong>WHY THE NUMBER IS REMEMBERED HERE AND NOT ON THE SECOND SCREEN.</strong> The
   * second screen needs the number to verify the code against. It cannot be carried
   * in the URL and it must not be written to disk — see {@code resumePhone} for the
   * whole argument. So the number is held in memory between the two screens, and it is
   * cleared as soon as the journey is picked up.
   */
  const sendCode = async () => {
    setError(null);
    try {
      await requestCode(phone);
      setPendingResumePhone(phone);
      onCodeSent?.(phone.trim());
    } catch {
      setError(t('common.error'));
    }
  };

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold text-ink-900">{t('flow.resumeContinue.phoneTitle')}</h2>

      {/*
        THE LINE THAT POINTS AT THE BANK'S LINK.

        <p><strong>WHY THIS IS A LINE AND NOT A BUTTON.</strong> The customer does not
        start an application here — the bank's administrator sends them a link, and that
        link is the only way in. A "Start KYC" button would have to start something, and
        there is nothing here that can start anything: the tenant is not known, and a
        customer cannot pick their own bank. So the line says where the journey begins
        and stops there.
      */}
      <p className="text-sm text-ink-600">{t('flow.resumeContinue.startViaBank')}</p>

      <p className="text-sm text-ink-600">{t('flow.resumeContinue.phoneHint')}</p>

      <div className="field">
        <label className="field__label" htmlFor="continuePhone">
          {t('common.phone')}
        </label>
        <input
          id="continuePhone"
          className="field__control"
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          value={phone}
          onChange={(event) => setPhone(event.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={isRequestingCode || phone.trim() === ''}
        onClick={() => void sendCode()}
      >
        {t('flow.resumeContinue.sendOtp')}
      </button>

      {error !== null ? (
        <p className="text-sm text-danger-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * The second screen: the code, and the button that picks the journey back up.
 *
 * <p><strong>WHY IT IS ITS OWN COMPONENT AND NOT A BRANCH OF THE PANEL.</strong> It
 * carries its own step, its own in-flight state and its own error handling, and the
 * panel above carries none of that. Folding it in would mean every branch of the panel
 * grew a second phone field and a second code field, and the branch that uses neither
 * would carry them anyway.
 *
 * <p><strong>AND WHY THE NUMBER IS NOT A FIELD ON THIS SCREEN.</strong> The customer
 * has already given it, and the code was sent to it. Asking again would be a second
 * chance to mistype the number — and a customer who mistypes it here is told their code
 * is wrong when the real fault is the number. So the number is read from memory and
 * shown as a reminder, not asked for.
 *
 * <p><strong>AND WHY THERE IS A WAY BACK TO THE NUMBER.</strong> The number may have
 * been mistyped on the first screen — and the code then never arrives, and the customer
 * is left waiting for an SMS that was sent to a number that is not theirs. Without a way
 * back, that customer has no recovery short of clearing their browser and starting over.
 * So there is a link that takes them back to the number screen.
 *
 * @param phone the number the code was sent to, if the caller knows it
 * @param onResumed called once the journey has been picked up
 * @param onBack called when the customer asks to change the number
 */
export function ResumeOtpStep({
  phone,
  onResumed,
  onBack,
}: {
  phone?: string;
  onResumed: () => void;
  onBack?: () => void;
}) {
  const { t, locale, numeral } = useTranslation();
  const { requestChoices, continueJourney, continueInBank, isContinuing } = useContinueJourney();

  const [code, setCode] = useState('');
  const [error, setError] = useState<string | null>(null);
  // Whether the bank ALREADY HOLDS this application. A boolean, and not the status
  // string — see the note where it is set.
  const [alreadySubmitted, setAlreadySubmitted] = useState(false);
  /*
    THE BANKS THE CUSTOMER MAY CHOOSE BETWEEN.

    <p><strong>WHY THE LIST IS EMPTY UNTIL THE CODE IS PROVED.</strong> The list of
    banks is only fetched after the code is accepted, because the code is the proof
    that the customer owns the number — and a number's banks are the number's business.
    So before the code is proved there is nothing to show, and after it there is
    either nothing (one application) or the list.

    <p><strong>AND WHY THE LIST IS NULL AND NOT EMPTY.</strong> "No choices" and "one
    application, so no choice to make" are different states: the first is a dead end
    the customer must be told about, and the second means the journey continues
    directly. An empty array cannot tell them apart.
  */
  const [bankChoices, setBankChoices] = useState<ResumeBankChoice[] | null>(null);
  const [chosenBankId, setChosenBankId] = useState<string | null>(null);

  /**
   * The number the code was sent to.
   *
   * <p><strong>WHY IT IS FALL BACK TO THE CALLER'S.</strong> The in-memory holder is
   * empty when the customer arrives straight at this screen — a reload, or a bookmarked
   * URL — and the caller may know the number from elsewhere. Neither is a reason to
   * refuse the customer a way in: the server will refuse a code sent to a different
   * number anyway, and it says so clearly.
   */
  const target = phone?.trim() ?? '';

  /**
   * Asks which banks this number has an unfinished application in.
   *
   * <p><strong>WHY THE LIST IS ASKED FOR RATHER THAN GUESSED AT.</strong> The client
   * cannot know how many banks the number has something in — only the server can, and
   * only after the code proved the number is the customer's. So the client asks, and
   * acts on the answer.
   *
   * <p><strong>AND THE LIST IS SHOWN ONLY WHEN THERE IS SOMETHING TO CHOOSE.</strong> One
   * bank is not a choice — the customer has nothing to decide, and a list of one would
   * ask them to confirm something they did not need to. So the state is left null
   * unless there are several, and null means "no choice was offered".
   */
  const askForBankChoices = async () => {
    const choices = await requestChoices(target, code);

    setBankChoices(choices.length > 1 ? choices : null);

    return choices;
  };

  const submit = async () => {
    setError(null);
    try {
      /*
        THE CHOICE IS ASKED FOR FIRST, AND THE CONTINUATION FOLLOWS IT.

        <p><strong>WHY THE LIST IS ASKED FOR BEFORE THE JOURNEY IS PICKED UP.</strong>
        The server's own continuation picks the NEWEST live journey when the customer
        names no bank. So a customer with an unfinished application in two banks who
        pressed "Resume application" would land in one of them — silently, and without
        being asked. The spec says the customer chooses, so the client asks for the list
        first and lets the customer pick.

        <p><strong>AND THE LIST IS THE ONLY CALL THAT CAN SAY WHETHER THERE IS A
        CHOICE.</strong> The server's own continuation answers with a token and a set of
        steps, so once it has answered the client can no longer tell whether it just
        continued the journey the customer meant — the answer would already be a
        continued journey. The list is the one call that says "exactly one" or "several",
        so it comes first.

        <p><strong>AND THE EXTRA ROUND TRIP IS THE PRICE OF THE CHOICE.</strong> A
        customer with one application waits for two calls instead of one. That is the
        cost of not silently landing a customer in the wrong bank's journey, and the
        wrong bank's journey is worse than a second second of waiting.

        <p><strong>THE TWO CALLS CARRY THE SAME PROOF.</strong> Both carry the code, and
        the code is what makes the number the customer's, so the second call proves
        nothing new and is refused if the code has expired in between.
      */
      const choices = await askForBankChoices();

      if (choices.length > 1) {
        // MORE THAN ONE BANK. The customer picks, and nothing is continued yet.
        return;
      }

      const only = choices[0];

      if (only !== undefined) {
        // EXACTLY ONE BANK. There is no choice to make, so the journey is continued
        // there — and the bank is named so the continuation is made in the bank the
        // list said the customer is at.
        await continueInBank(target, code, only.clientId);
        clearPendingResumePhone();
        onResumed();
        return;
      }

      // NO LIVE JOURNEY AT ALL. The plain continuation is asked, because it can report
      // the refusals the choice list cannot — a submitted application, an expired
      // window — and the customer needs to be told which.
      await continueJourney(target, code);
      // The number has done its work. It is not held any longer than it needs to be.
      clearPendingResumePhone();
      onResumed();
    } catch (caught) {
      // AN ALREADY-SUBMITTED APPLICATION IS NOT AN ERROR. It is a FACT about the
      // customer's journey, and the fact is that the bank has their application and the
      // customer may not change it.
      //
      // So it is shown as the CONFIRMATION — the same thank-you the customer saw when
      // they submitted — carrying the status, and the journey is NOT reopened. Showing
      // it as a red error would tell a customer their application had failed, when it
      // has not failed at all: it is sitting with the bank.
      if (caught instanceof ApiError && caught.is('session.resume_already_submitted')) {
        // THE SERVER HAS SAID THE APPLICATION IS WITH THE BANK, AND THAT IS THE FACT
        // THE SCREEN IS ABOUT. THE STATUS IS NOT SHOWN.
        //
        // <p><strong>WHY THE STATUS IS NOT WHAT TURNS THE SCREEN ON.</strong> Gating the
        // thank-you on the status string meant that a server which named the code but
        // carried no status fell back to the resume FORM — so a customer whose
        // application was sitting with the bank was shown "Continue your verification"
        // again, which is the opposite of what happened. The CODE alone says the
        // application cannot be reopened, and that is enough to replace the form.
        //
        // <p><strong>AND WHY THE STATUS IS NOT SHOWN AT ALL.</strong> It is the bank's
        // internal workflow — which of its own staff currently hold the application. The
        // customer asked to open an account, not to watch the bank's queue, and the
        // status teaches them the bank's vocabulary for something that is none of their
        // business. So the flag is a boolean: the bank has it, and the customer is told
        // the bank will contact them.
        setAlreadySubmitted(true);
        return;
      }

      setError(
        caught instanceof ApiError
          ? translateResumeError(caught, locale, t)
          : t('common.error'),
      );
    }
  };

  /**
   * Continues the journey in the bank the customer picked.
   *
   * <p><strong>WHY IT IS A SEPARATE CALL AND NOT A RETRY WITH A PARAMETER.</strong> The
   * server's choice endpoint narrows the search to one bank, so the continuation it
   * answers is the one in that bank. The client cannot widen it: it can only name a
   * bank the server already offered.
   */
  const continueInChosenBank = async () => {
    if (chosenBankId === null) {
      setError(t('flow.resumeContinue.noBankChosen'));
      return;
    }

    setError(null);
    try {
      await continueInBank(target, code, chosenBankId);
      clearPendingResumePhone();
      onResumed();
    } catch (caught) {
      if (caught instanceof ApiError && caught.is('session.resume_already_submitted')) {
        setAlreadySubmitted(true);
        return;
      }

      setError(
        caught instanceof ApiError
          ? translateResumeError(caught, locale, t)
          : t('common.error'),
      );
    }
  };

  // THE THANK-YOU, FOR AN APPLICATION THE BANK ALREADY HOLDS.
  //
  // <p><strong>WHY IT REPLACES THE FORM RATHER THAN SITTING ABOVE IT.</strong> The
  // form's only purpose is to open a journey, and this journey cannot be opened. A
  // customer left staring at a code field they may not use would keep typing into it.
  //
  // <p><strong>AND WHY THERE IS NO STATUS ON IT.</strong> The server's status is the
  // bank's internal workflow — whether it is at the maker stage or the checker stage. The
  // customer is told the bank has their application and will contact them, and that is the
  // whole of what they need to know. Showing "PENDING_MAKER" would put the bank's
  // staffing pipeline in front of a customer who has no business knowing it.
  //
  // <p><strong>AND WHY IT IS THE SAME COPY AS THE POST-SUBMIT THANK-YOU.</strong> A
  // customer who submits and then comes back must see the SAME screen, not a similar
  // one. The application is in the same state, so the message is the same message — and
  // a customer who sees two different confirmations for one application concludes that
  // one of them is wrong.
  if (alreadySubmitted) {
    return (
      <div className="notice notice--success" role="status" aria-live="polite">
        <div>
          <p className="notice__title">{t('flow.submit.success')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-4">
      <h2 className="text-xl font-bold text-ink-900">{t('flow.resumeContinue.verifyTitle')}</h2>

      {bankChoices !== null && bankChoices.length > 0 ? (
        <BankChoiceList
          choices={bankChoices}
          chosenBankId={chosenBankId}
          disabled={isContinuing}
          onChoose={setChosenBankId}
          onContinue={() => void continueInChosenBank()}
          onError={setError}
        />
      ) : null}

      <p className="text-sm text-ink-600">
        {t('flow.resumeContinue.verifyHint', { length: numeral(6) })}
      </p>

      <div className="field">
        <label className="field__label" htmlFor="continueCode">
          {t('flow.otp.code')}
        </label>
        <input
          id="continueCode"
          className="field__control"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          maxLength={6}
          value={code}
          onChange={(event) => setCode(event.target.value)}
        />
      </div>

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={isContinuing || code.trim() === ''}
        onClick={() => void submit()}
      >
        {t('flow.resumeContinue.verifyOtp')}
      </button>

      {/*
        THE WAY BACK TO THE NUMBER.

        <p><strong>WHY IT IS A GHOST BUTTON AND NOT A LINK.</strong> A link navigates the
        browser, and the number is held in memory — so a plain anchor would leave the
        page, lose the number, and land on a screen with no number in it. A button runs
        the app's own navigation, and the number survives the round trip.
      */}
      {onBack !== undefined ? (
        <button type="button" className="btn btn--ghost btn--block" onClick={onBack}>
          {t('flow.resumeContinue.backToPhone')}
        </button>
      ) : null}

      {error !== null ? (
        <p className="text-sm text-danger-700" role="alert">
          {error}
        </p>
      ) : null}
    </div>
  );
}

/**
 * Turns a refusal into a message the customer can act on.
 *
 * <p><strong>WHY THE SERVER'S CODE IS READ HERE AND NOT GENERICALLY.</strong> "Your
 * application has already been submitted" and "This code is not correct" are different
 * facts and need different actions: one ends the journey, the other asks for a retype.
 * A single generic message for both would send a customer round a loop of guessing codes
 * for an application that is already with the bank.
 *
 * <p><strong>AND THE STATUS IS PUT INTO THE MESSAGE.</strong> "It has already been
 * submitted" leaves the customer asking "submitted to whom, and what happens now?" — the
 * status is the second half of the answer, and the server sends it in the error's
 * details. So it is read out of there and interpolated.
 */
/**
 * The list of banks the customer may continue in.
 *
 * <p><strong>WHY IT CARRIES THE BANK'S NAME AND NOTHING ELSE.</strong> The customer
 * chooses a bank by its name — they do not know its tenant id, and the tenant id is not
 * for them. So each row is the bank's display name and a radio button, and the id is
 * carried in the input's value where the customer never sees it.
 *
 * <p><strong>AND WHY IT IS A RADIO GROUP AND NOT A DROPDOWN.</strong> A dropdown hides
 * the other banks behind a click, so a customer with two applications in two banks may
 * never notice they have a choice. The list shows every bank at once — and the server
 * only ever sends the banks this number has something in, so the list is never a window
 * onto somebody else's banks.
 */
function BankChoiceList({
  choices,
  chosenBankId,
  disabled,
  onChoose,
  onContinue,
  onError,
}: {
  choices: ResumeBankChoice[];
  chosenBankId: string | null;
  disabled: boolean;
  onChoose: (clientId: string) => void;
  onContinue: () => void;
  onError: (message: string) => void;
}) {
  const { t } = useTranslation();

  return (
    <fieldset className="flex flex-col gap-2 rounded-lg border border-ink-200 p-4">
      <legend className="text-sm font-semibold text-ink-900">
        {t('flow.resumeContinue.chooseBankTitle')}
      </legend>

      <p className="text-sm text-ink-600">{t('flow.resumeContinue.chooseBankHint')}</p>

      {choices.map((choice) => (
        <label
          key={choice.clientId}
          className="flex cursor-pointer items-center gap-2 text-sm text-ink-900"
        >
          <input
            type="radio"
            name="resumeBankChoice"
            value={choice.clientId}
            checked={chosenBankId === choice.clientId}
            onChange={() => onChoose(choice.clientId)}
          />
          {choice.displayName}
        </label>
      ))}

      <button
        type="button"
        className="btn btn--primary btn--block"
        disabled={disabled || chosenBankId === null}
        onClick={() => {
          if (chosenBankId === null) {
            onError(t('flow.resumeContinue.noBankChosen'));
            return;
          }
          onContinue();
        }}
      >
        {t('flow.resumeContinue.continueInBank')}
      </button>
    </fieldset>
  );
}

function translateResumeError(
  error: ApiError,
  locale: Parameters<typeof translateErrorCode>[1],
  t: (key: string) => string,
): string {
  if (
    error.is('session.resume_already_submitted') ||
    error.is('session.resume_not_resumable') ||
    error.is('session.resume_expired') ||
    error.is('session.resume_otp_invalid') ||
    error.is('session.resume_otp_locked') ||
    error.is('session.resume_otp_resend_limit') ||
    error.is('session.resume_invalid_contact')
  ) {
    const status = error.details['status'];

    return translateErrorCode(
      error.code,
      locale,
      error.message,
      typeof status === 'string' ? { status } : undefined,
    );
  }
  return t('common.error');
}
