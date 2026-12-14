import { useNavigate } from 'react-router-dom';
import { ResumePhoneStep } from './ResumeSteps';

/**
 * The resume page — a way back into an unfinished journey.
 *
 * <p><strong>WHY THIS IS A ROUTE AND NOT JUST A PANEL INSIDE THE FLOW.</strong> A
 * customer who cancels is sent to the root, and the root sends an unauthenticated
 * visitor to the staff login page — a page a customer has no credentials for and
 * cannot use. So the customer who cancelled had no way back at all. This route is
 * that way back: {@code /resume} is a URL they can be given, bookmarked, or
 * returned to, and it is reachable without a handoff code and without a session
 * token.
 *
 * <p><strong>WHY IT USES THE SAME STEPS AS THE EXPIRED-SESSION CASE.</strong> There is
 * one way to resume — the phone number plus the code — and there is no reason for
 * the panel to know which route the customer arrived from. Two panels would be two
 * copies of the same form, and they would drift.
 *
 * <p><strong>AND WHY THERE IS ONLY ONE FORM.</strong> The panel used to offer a resume
 * link and a bare OTP as well, and neither worked against the running API. The one
 * that does work is the phone number plus the code, so it is the only one offered.
 *
 * <p><strong>AND WHY THE FIRST SCREEN IS THE NUMBER ALONE.</strong> The code does not
 * exist until the platform has sent it, and the platform sends it only when the
 * customer gives the number. So this screen asks for the number and does nothing else —
 * and the code is asked for on {@code /resume/verify}, which is the next screen.
 */
export function ResumePage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto w-full max-w-lg py-6">
      <ResumePhoneStep
        onCodeSent={() => {
          // The code has been sent. The next screen is the one that takes the code.
          navigate('/resume/verify');
        }}
      />
    </div>
  );
}

export default ResumePage;
