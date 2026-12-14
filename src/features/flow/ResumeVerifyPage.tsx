import { useNavigate } from 'react-router-dom';
import { ResumeOtpStep } from './ResumeSteps';
import { clearPendingResumePhone, getPendingResumePhone } from './resumePhone';

/**
 * The resume verification page — the second screen of the "come back later" path.
 *
 * <p><strong>WHY IT IS A SEPARATE ROUTE AND NOT A STEP WITHIN THE RESUME PAGE.</strong>
 * The customer gives their number on one screen and types the code on the next. Two
 * screens, two URLs, and the browser's Back button means what a customer expects it to
 * mean: Back from the code screen returns to the number screen, where they can correct
 * a mistyped number without hunting for a control.
 *
 * <p><strong>WHY THE NUMBER IS NOT ASKED FOR AGAIN.</strong> It was already given, and
 * the code was sent to it. Asking again would offer a customer a second chance to
 * mistype the number — and a customer who mistypes it here is told their code is wrong
 * when the real fault is the number. So the number is read from memory.
 *
 * <p><strong>AND WHY A RELOAD LANDS HERE WITH NO NUMBER.</strong> The number is held in
 * memory and nowhere else — not in the URL, not in {@code localStorage} — so a reload
 * forgets it. See {@code resumePhone} for why. The customer is still let through: the
 * server matches the code against the number the customer gives, and says clearly when
 * they do not match.
 */
export function ResumeVerifyPage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto w-full max-w-lg py-6">
      <ResumeOtpStep
        phone={getPendingResumePhone() ?? undefined}
        onResumed={() => {
          // The journey has been picked up: the token is in memory and the stores hold
          // the server's progress. The flow is where the journey continues.
          navigate('/flow', { replace: true });
        }}
        onBack={() => {
          // The customer wants to correct the number. The number in memory is forgotten
          // so the next screen starts empty, and the customer is sent to the screen that
          // asks for it.
          clearPendingResumePhone();
          navigate('/resume');
        }}
      />
    </div>
  );
}

export default ResumeVerifyPage;
