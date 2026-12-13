import { useNavigate } from 'react-router-dom';
import { ResumePanel } from './ResumePanel';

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
 * <p><strong>WHY IT USES THE SAME PANEL AS THE EXPIRED-SESSION CASE.</strong> There is
 * one way to resume — the phone number plus the code — and there is no reason for
 * the panel to know which route the customer arrived from. Two panels would be two
 * copies of the same form, and they would drift.
 *
 * <p><strong>AND WHY THERE IS ONLY ONE FORM.</strong> The panel used to offer a resume
 * link and a bare OTP as well, and neither worked against the running API. The one
 * that does work is the phone number plus the code, so it is the only one offered.
 */
export function ResumePage() {
  const navigate = useNavigate();

  return (
    <div className="mx-auto w-full max-w-lg py-6">
      <ResumePanel
        onResumed={() => {
          // The panel has put the customer back into their session: the token is in
          // memory, the stores hold the server's progress. The flow is where the
          // journey continues.
          navigate('/flow', { replace: true });
        }}
      />
    </div>
  );
}

export default ResumePage;
