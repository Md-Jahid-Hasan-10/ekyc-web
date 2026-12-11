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
 * copies of the same three modes, and they would drift.
 *
 * <p><strong>WHY THE CONTINUATION IS THE DEFAULT MODE HERE.</strong> On this page
 * the customer has no live session, so the "continue" mode — the one that picks an
 * existing journey up where it was left — is the mode that answers the question they
 * came with. The link and OTP modes still work: they are the paths for a customer
 * whose session the server still knows about.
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
