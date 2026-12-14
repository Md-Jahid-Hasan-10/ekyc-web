import { describe, expect, it, vi, beforeEach, afterEach } from "vitest";
import { act, screen, waitFor } from "@testing-library/react";
import { MemoryRouter, Route, Routes } from "react-router-dom";
import { useStaffStore } from "@/stores/staffStore";
import { renderWithProviders } from "@/test/renderWithProviders";
import { ReviewLayout } from "./ReviewLayout";

/**
 * The reviewer layout's test.
 *
 * <p><strong>WHAT IS BEING PROVEN HERE.</strong> The reviewer queue holds the bank's case
 * list, so the question is who may be admitted to it.
 *
 * <ul>
 *   <li><strong>A SIGNED-OUT VISITOR IS SENT TO THE LOGIN PAGE.</strong> Not shown an
 *       empty queue with no explanation — which is what a person opening a bookmark on a
 *       machine left unlocked at the branch would otherwise see.</li>
 *   <li><strong>IT REDIRECTS RATHER THAN REFUSING.</strong> A refusal page would tell an
 *       anonymous visitor that the console exists and that they are forbidden from it.</li>
 * </ul>
 */

/**
 * Renders the layout with a child route inside it.
 */
function renderLayout() {
  return renderWithProviders(
    <MemoryRouter initialEntries={["/review"]}>
      <Routes>
        <Route path="/review" element={<ReviewLayout />}>
          <Route index element={<p>the queue</p>} />
        </Route>
        <Route path="/auth/login" element={<p>the login page</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

describe("the reviewer layout", () => {
  beforeEach(() => {
    globalThis.fetch = vi.fn(
      async (_url: string, _init?: RequestInit) =>
        ({
          ok: true,
          status: 200,
          headers: { get: () => null },
          json: () =>
            Promise.resolve({
              data: { id: "tenant-1", name: "Demo Bank of Bangladesh" },
              error: null,
              requestId: "r",
            }),
        }) as unknown as Response,
    ) as unknown as typeof fetch;
  });

  afterEach(() => {
    vi.restoreAllMocks();
    globalThis.fetch = vi.fn() as unknown as typeof fetch;
    // THE RESET IS INSIDE act(). The mounted layout is subscribed to the store, so
    // resetting it re-renders that layout — and an update outside act() is a warning
    // about work the test did not wait for.
    act(() => {
      useStaffStore.getState().signOut();
    });
  });

  it("sends a signed-out visitor to the login page instead of the queue", async () => {
    // THE RESTORE HAS FINISHED, AND IT FOUND NOTHING. In the real app the restorer
    // always runs and always clears the flag — a visitor with no stored token is
    // "restored: false", which clears the flag and leaves the guard with a known
    // answer. The test states that end state directly.
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: false });
    });

    renderLayout();

    // THE REDIRECT IS WAITED FOR, NOT ASSUMED. React Router's Navigate resolves on an
    // effect, so the login page appears a tick after the first render — asserting
    // synchronously would read the tree mid-redirect and pass or fail by luck.
    await waitFor(() => {
      expect(screen.getByText("the login page")).toBeTruthy();
    });
    expect(screen.queryByText("the queue")).toBeNull();
  });

  it("admits a signed-in staff user to the queue", () => {
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: "maker@demobank.bd", roles: ["MAKER"] });
    });

    renderLayout();

    expect(screen.getByText("the queue")).toBeTruthy();
    expect(screen.queryByText("the login page")).toBeNull();
  });

  it("BREAK: WAITS while the session is being restored instead of redirecting", async () => {
    // THE STATE IMMEDIATELY AFTER A RELOAD. The access token lives in memory, so it is
    // gone; the refresh token is on disk and is about to be exchanged for a new access
    // token. The store says "not signed in" — but that is not a ANSWER yet, it is a
    // QUESTION, and the question has not been answered yet.
    //
    // A guard that redirects on this state throws the user out on every refresh, which
    // is the bug the `restoring` flag exists to remove.
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    // THE WAIT IS NOT A BLANK SCREEN THAT NEVER ENDS — the queue is NOT shown either,
    // because the answer is not known. But the LOGIN PAGE IS NOT SHOWN, because the
    // user is signed in and merely not yet known to be.
    await waitFor(() => {
      expect(screen.queryByText("the login page")).toBeNull();
    });
    expect(screen.queryByText("the queue")).toBeNull();
  });

  it("BREAK: admits the user once the restore finishes and the session is good", async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    // THE RESTORE LANDS. The store now knows who this is.
    act(() => {
      useStaffStore
        .getState()
        .signIn({ email: "maker@demobank.bd", roles: ["MAKER"] });
    });

    expect(screen.getByText("the queue")).toBeTruthy();
    expect(screen.queryByText("the login page")).toBeNull();
  });

  it("BREAK: sends the user to the login page when the restore finishes and the session is NOT good", async () => {
    act(() => {
      useStaffStore.setState({ signedIn: false, restoring: true });
    });

    renderLayout();

    // THE RESTORE FAILED. The flag is cleared, and the guard now acts on a known
    // answer — so it redirects, and it redirects exactly once.
    act(() => {
      useStaffStore.getState().finishRestoring();
    });

    await waitFor(() => {
      expect(screen.getByText("the login page")).toBeTruthy();
    });
  });

  it('shows the reviewer the name of the bank whose cases they are holding', async () => {
    // THE REVIEWER IS DECIDING CASES THAT BELONG TO ONE BANK. The name is what tells
    // them whose — and without it, a queue of another bank's cases looks exactly like
    // a queue of their own.
    act(() => {
      useStaffStore.getState().signIn({ email: 'maker@demobank.bd', roles: ['MAKER'] });
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
    });
    expect(screen.getByText('the queue')).toBeTruthy();
  });

  it('shows the CHECKER the bank name too', async () => {
    act(() => {
      useStaffStore.getState().signIn({ email: 'checker@demobank.bd', roles: ['CHECKER'] });
    });

    renderLayout();

    await waitFor(() => {
      expect(screen.getByText('Demo Bank of Bangladesh')).toBeTruthy();
    });
  });
});
