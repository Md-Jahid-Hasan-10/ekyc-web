import type { MessageTree } from '../types';

/**
 * The English messages.
 *
 * <p>Structurally identical to the Bangla catalogue: the same keys, the same placeholders.
 * The i18n check script fails the build if they ever diverge.
 *
 * <p><strong>Why English exists at all.</strong> The bank's own staff and the reviewers
 * read it, and a customer who prefers English should not be forced into Bangla. It is the
 * secondary locale; Bangla is the primary one.
 *
 * <p><strong>Why the English is not a word-for-word mirror of the Bangla.</strong> It is
 * the other way round. The Bangla is the copy that has to read naturally to the customer
 * (MASTER.md task 8.21), and the English says the same thing in the way English says it.
 * Where the Bangla needed a phrase English does not have, the English says what the
 * customer needs to know rather than translating the grammar.
 */
export const en: MessageTree = {
  app: {
    title: 'eKYC Verification',
    loading: 'Please wait...',
    retry: 'Try again',
    cancel: 'Cancel',
    next: 'Next',
    back: 'Back',
    submit: 'Submit',
    close: 'Close',
    skipToContent: 'Skip to main content',
    footerNote: 'Your information is kept secure.',
    signOut: 'Sign out',
  },

  common: {
    error: 'Something went wrong. Please try again.',
    networkError: 'There is a problem with the internet connection. Check your connection and try again.',
    timeout: 'The request did not finish in time. Please try again.',
    tooManyRequests: 'Too many attempts. Please try again in a moment.',
    sessionExpired: 'Your session has expired. Contact the branch to start again.',
    unknownError: 'An unexpected problem occurred. Please try again, or contact the branch.',
    phone: 'Mobile number',
    phoneLastDigits: 'last 4 digits',
    email: 'Email address',
    reference: 'Customer reference',
    stepOf: 'Step {current} of {total}',
    /*
     * THE SHOW AND HIDE LABELS.
     *
     * <p><strong>WHY THEY DO NOT SAY "PASSWORD".</strong> These name the toggle BUTTON, and
     * the button's label is what a screen reader announces and what the tests match on. A
     * label that also said "password" would be matched by the searches for the password
     * field itself, and every one of those searches would find two things instead of one.
     * The field's own label already says "Password"; the button only has to say whether
     * the field is being shown or hidden.
     */
    show: 'Show',
    hide: 'Hide',
  },

  auth: {
    login: {
      title: 'Sign in',
      staffOnly: 'This page is for staff only.',
      /*
       * THE FIELD IS AN EMAIL, NOT A USERNAME.
       *
       * The API resolves the tenant from the address, so the sign-in form does not ask
       * for a tenant and does not ask for a "username" that is really an address. The
       * label says what the field is.
       */
      email: 'Email address',
      password: 'Password',
      submit: 'Sign in',
      failed:
        'The email address or password is incorrect. Please check both and try again.',
      emailRequired: 'Enter your email address.',
      passwordRequired: 'Enter your password.',
      /*
       * THE LINK TO THE INVITATION PAGE.
       *
       * <p><strong>WHY IT IS HERE AND NOT ONLY ON THE INVITATION PAGE.</strong> Somebody
       * who has been invited arrives at the sign-in page first — it is where the browser
       * starts them — and if that page offers no way through to the invitation page, they
       * have to be told a URL by somebody.
       *
       * <p><strong>IT NAMES THE AUDIENCE, BECAUSE THE PAGE IS FOR ONE AUDIENCE.</strong>
       * "Invited?" is what tells somebody holding a token that this link is for them.
       *
       * <p><strong>AND IT IS A LINK, NOT A SECOND SUBMIT BUTTON.</strong> A person on this
       * page is trying to SIGN IN. Offering "create my account" as a button of equal
       * weight would offer them the wrong action for the state they are in. It reads as
       * the secondary path, which is what it is.
       */
      signUpLink: 'Invited? Set your password',
      /*
       * THE LINK TO THE RESET PAGE.

       * <p><strong>WHY IT SITS BESIDE THE INVITATION LINK.</strong> These two are the two
       * ways somebody who cannot sign in gets in: one for a person who has never had a
       * password, and one for a person who has had one and has forgotten it. They are the
       * same class of situation, and a person in that state does not know which of the two
       * is theirs — so each link says which one it is for.
       */
      forgotPasswordLink: 'Forgot your password?',
    },
    /*
     * THE PASSWORD-RESET PAGE.
     *
     * <p><strong>WHY THE INSTRUCTIONS NAME BOTH TIERS.</strong> The page cannot ask who
     * is asking — there is no session, and the key alone is the credential. So both
     * instructions are shown and the reader finds their own: a tenant administrator asks
     * the platform, and a maker or a checker asks their own bank's administrator.
     */
    passwordReset: {
      title: 'Reset your password',
      description:
        'Enter the reset key your administrator gave you, and choose a password of your own.',
      whoHasTheKey: 'Who gives you the key?',
      tenantAdminInstruction:
        'If you are a tenant administrator, ask the platform administrator for your reset key.',
      staffInstruction:
        'If you are a maker or a checker, ask your own bank administrator for your reset key.',
      key: 'Reset key',
      keyRequired: 'Enter the reset key.',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Reset password',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the password.',
      invalidKey:
        'The reset key is incorrect, has expired, or has already been used. Ask your administrator for a new one.',
      doneTitle: 'Your password has been reset',
      doneBody: 'You can now sign in with your new password.',
      signInLink: 'Sign in',
    },
    passwordSet: {
      title: 'Set your password',
      description:
        'Enter the invitation code from your email and choose a password of your own.',
      invitationCode: 'Invitation code',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Set password',
      mismatch: 'The two passwords do not match. Type the same password twice.',
      invalidInvitation:
        'The invitation code is incorrect or has expired. Ask for a new invitation email.',
      invitationCodeRequired: 'Enter the invitation code.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the password.',
      /*
       * THE WAY BACK TO SIGNING IN.
       *
       * <p>Somebody who already has a password can land here by mistake — a stale link, a
       * bookmark, a colleague's invitation email. Without a way out they are stuck: the
       * form refuses a code they do not have, and the page never mentions that signing in
       * is the other thing one can do here.
       */
      signInLink: 'Already have a password? Sign in',
    },
    passwordChange: {
      title: 'Change your password',
      description: 'You must change your password after your first sign-in.',
      currentPassword: 'Current password',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Change password',
      mismatch: 'The two passwords do not match. Type the same password twice.',
      wrongCurrent: 'The current password is incorrect. Please enter it again.',
      currentPasswordRequired: 'Enter your current password.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the password.',
    },
    passwordStrength: {
      label: 'Password strength',
      hint: 'Use at least 12 characters and three kinds of character.',
    },
  },

  /*
   * THE SETTINGS PAGE.
   *
   * <p><strong>WHY IT IS ITS OWN NAMESPACE AND NOT PART OF {@code auth}.</strong> The
   * {@code auth} namespace is the sign-in journey — the pages a person reaches BEFORE
   * they have a session, and the forced password change. The settings page is the one
   * they reach AFTER, from the profile menu, and it is a page rather than a step in a
   * journey. Putting it in {@code auth} would make the namespace mean two different
   * things.
   */
  settings: {
    title: 'Settings',
    description: 'Your account, and the password you sign in with.',
    account: {
      title: 'Your account',
      email: 'Email address',
      role: 'Role',
      /*
       * WHAT IS NOT KNOWN IS NOT INVENTED.
       *
       * <p>A platform administrator works for every bank, so there is no bank name to
       * name, and the role label arrives only once the current-user endpoint has been
       * read. Until then the page says so rather than drawing an empty line that looks
       * broken.
       */
      unknown: 'Not available yet',
    },
    profileMenu: {
      /*
       * THE MENU BUTTON'S NAME.
       *
       * <p>It says "Account" and not the person's email address, because the email is
       * already drawn inside the button — naming the button with it would read the
       * address twice.
       */
      label: 'Account',
      settings: 'Settings',
    },
    password: {
      title: 'Change your password',
      description:
        'Choose a new password you do not use anywhere else. You will be signed out of other devices.',
      currentPassword: 'Current password',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Save password',
      /*
       * THE SUCCESS MESSAGE.
       *
       * <p>It says what happened AND what is now true, because the change also signs the
       * person out everywhere else — a fact worth knowing rather than discovering.
       */
      success: 'Your password has been changed. Other sessions have been signed out.',
      wrongCurrent: 'The current password is incorrect. Please enter it again.',
      mismatch: 'The two passwords do not match. Type the same password twice.',
      policy: 'The password does not meet the platform’s password policy.',
      currentPasswordRequired: 'Enter your current password.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the password.',
    },
  },

  review: {
    title: 'Review',

    /*
     * THE NAMES OF THE REQUEST'S FIELDS.
     *
     * <p><strong>WHY THE FIELDS HAVE NAMES AT ALL.</strong> The API carries the
     * account-opening facts as JSON strings, because a column's value is what a database
     * holds. Unpacked, they are a list of server field names — fullName,
     * sharePercentage, nidOrBirthCertificateNo — and a reviewer deciding whether to open
     * an account is not a JSON reader. So each field has a name a person can read, and
     * this namespace is where those names live.
     *
     * <p><strong>AND WHY A FIELD WITH NO NAME HERE IS STILL SHOWN.</strong> A bank can
     * configure a step with a field the platform has never heard of. The fact is not
     * dropped — it is shown under its own name, set apart, because it is the unusual
     * thing about the case.
     */
    fields: {
      fullName: 'Full name',
      fatherName: "Father's name",
      motherName: "Mother's name",
      dateOfBirth: 'Date of birth',
      gender: 'Gender',
      profession: 'Profession',
      monthlyIncome: 'Monthly income',
      sourceOfFunds: 'Source of funds',
      presentAddress: 'Present address',
      permanentAddress: 'Permanent address',
      sameAsPresent: 'Permanent address is the same as the present address',
      email: 'Email',
      phone: 'Phone',
      accountType: 'Account type',
      currency: 'Currency',
      initialDeposit: 'Initial deposit',
      maximumInitialDeposit: 'Maximum initial deposit',
      modeOfOperation: 'Mode of operation',
      statementPreference: 'Statement preference',
      smsAlert: 'SMS alerts',
      relationship: 'Relationship',
      nidOrBirthCertificateNo: 'NID or birth certificate number',
      address: 'Address',
      sharePercentage: 'Share of the balance',
      guardianName: "Guardian's name",
      guardianRelationship: "Guardian's relationship",
      services: 'Services',
      termsAccepted: 'Terms and conditions accepted',
      internetBanking: 'Internet banking',
      mobileBanking: 'Mobile banking',
      debitCard: 'Debit card',
      smsBanking: 'SMS banking',
      eStatement: 'E-statement',
      status: 'Status',
      checked: 'Checked',
      bypassed: 'Bypassed',
      capturedSides: 'Sides captured',
      ocrFields: 'Fields read from the card',
      phoneBound: 'Number bound to the session',
      hash: 'Reference',
      masked: 'Number',
      channel: 'Channel',
    },

    /*
     * THE THREE DROPDOWNS' OWN ANSWERS, IN ENGLISH.
     *
     * <p><strong>WHY THE CUSTOMER'S THREE QUESTIONS NEED THEIR OWN ANSWERS HERE.</strong>
     * The bank edits its risk matrix in the console, and the option's LABEL there is the
     * one the reviewer reads. The customer answers the same question on their phone, and
     * the platform's own wording for an answer is the one that reads like a bank form.
     *
     * <p><strong>AND THE OPTION'S CODE IS THE KEY, NOT ITS TEXT.</strong> A bank may
     * rename an option, and the platform must not show a stale name for an answer the
     * bank has changed — so the customer's label is looked up by the option's CODE, and
     * the bank's own label is what the customer sees when the code is not one the
     * platform knows. The bank's text is never lost; it is the fallback.
     */
    riskOptions: {
      profession: {
        SALARIED_PRIVATE: 'Salaried (private)',
        GOVERNMENT_SERVICE: 'Government service',
        BUSINESS_OWNER: 'Business owner',
        SELF_EMPLOYED_FREELANCER: 'Self-employed / Freelancer',
        PROFESSIONAL: 'Professional (doctor, engineer, lawyer)',
        STUDENT: 'Student',
        HOMEMAKER: 'Homemaker',
        FARMER: 'Farmer',
        RETIRED: 'Retired',
        POLITICIAN_SPO: 'Politician / senior public official',
        UNEMPLOYED: 'Unemployed',
        OTHER: 'Other',
      },
      monthlyIncome: {
        BELOW_25K: 'Below 25,000',
        BETWEEN_25K_50K: '25,000 to 50,000',
        BETWEEN_50K_100K: '50,001 to 100,000',
        BETWEEN_100K_200K: '100,001 to 200,000',
        ABOVE_200K: 'Above 200,000',
      },
      sourceOfFunds: {
        SALARY: 'Salary',
        BUSINESS_INCOME: 'Business income',
        REMITTANCE: 'Remittance',
        SAVINGS: 'Savings',
        INVESTMENT: 'Investment',
        INHERITANCE_OR_GIFT: 'Inheritance or gift',
        AGRICULTURE: 'Agriculture',
        OTHER: 'Other',
      },
    },

    /*
     * THE REVIEWER'S STRINGS (task 9.12).
     *
     * <p><strong>WHY THE REVIEWER'S COPY IS IN THE SAME CATALOGUE AS THE CUSTOMER'S.</strong>
     * The reviewer app and the customer flow are two modes of one bundle, and they share
     * one translation machinery, one locale switcher and one check script. Splitting the
     * catalogues would mean two sets of files to keep in step for no gain.
     *
     * <p><strong>AND WHY THERE IS NO FREE-TEXT REJECT REASON.</strong> The reason code is
     * a select. A reviewer types a comment for the CASE FILE; the customer's message is
     * built from the reason code, so no reviewer sentence can reach them.
     */
    connection: {
      title: 'Sign in again',
      staffToken: 'Your staff token',
      hint: 'Your staff token is not in this browser any more — a page refresh clears it, because a token kept on a shared machine is a token on a shared machine. Paste it here to carry on. It is held in memory only.',
    },

    queue: {
      title: 'Cases awaiting review',
      filters: 'Filters',
      filterStatus: 'Status',
      filterRisk: 'Risk grade',
      filterBranch: 'Branch',
      filterAgeDays: 'Age (days)',
      filterFrom: 'Submitted from',
      filterTo: 'Submitted to',
      anyStatus: 'Any status',
      anyRisk: 'Any grade',
      anyBranch: 'Any branch',
      anyAge: 'Any age',
      clearFilters: 'Clear filters',
      loading: 'Loading cases…',
      loadFailed: 'The cases could not be loaded.',
      empty: 'There are no cases waiting for review.',
      emptyFiltered: 'No case matches these filters. Clear them to see the whole queue.',
      columnCustomer: 'Customer',
      columnStatus: 'Status',
      columnRisk: 'Risk',
      columnBranch: 'Branch',
      columnSubmitted: 'Submitted',
      columnAge: 'Age',
      pagination: 'Pagination',
      previousPage: 'Previous',
      nextPage: 'Next',
      pageNumber: 'Page {page}',
    },

    detail: {
      title: 'Case',
      customer: 'Customer record',
      customerReference: 'Customer reference',
      status: 'Status',
      branch: 'Branch',
      branchDistrict: 'District',
      branchThana: 'Thana',
      phone: 'Phone',
      email: 'Email',
      submitted: 'Submitted',
      verdict: 'Verdict',
      undecided: 'Not decided yet',
      completedSteps: 'Completed steps',
      noSteps: 'No step completed successfully.',
      /*
        THE QUESTIONNAIRE AND THE NID RESULT.

        <p><strong>WHY THESE ARE ON THE REVIEWER'S SCREEN AND WHY THEY ARE NOT HIDDEN.</strong>
        A maker cannot decide a case about the purpose of the account without seeing the
        answer, and cannot weigh an identity card without seeing what came back from the
        card step. They are the customer's own facts and the platform's observation of the
        card — not the platform's internal tuning and not a reviewer's opinion, so they do
        not fall under the omission policy the rest of this namespace follows.
      */
      questionnaire: 'Questionnaire answers',
      /*
        THE "NO ANSWERS" LINE IS GONE.

        The platform has RETIRED the questionnaire — it no longer asks it, so a new
        application has no questionnaire answers at all. A reviewer shown "No
        questionnaire answers were recorded" would conclude something was missing, when
        in fact nothing was asked: a false alarm on every case the bank opens from now
        on. So the whole section is hidden when there are no answers, and this line —
        which only existed to explain an empty section — has nothing left to explain.
      */
      questionnaireAnswer: 'Answer',
      nidResult: 'National identity card',
      /*
        THE IDENTITY CARD'S STATUS.

        <p><strong>WHY THE STATUS IS ITS OWN FACT AND NOT INFERRED.</strong> A reviewer
        looking at a case with a bypassed card check needs to know the identity check was
        BYPASSED — that is a materially different case from one where the card was read
        and came back clean. A payload with no fields looks the same either way, so the
        status is carried explicitly.
      */
      nidStatus: 'Identity card check',
      nidStatusVerified: 'Verified',
      nidStatusBypassed: 'Bypassed',
      nidStatusUnknown: 'Not checked',
      /*
        THE PHOTOGRAPHS.

        <p>The card's two sides and the selfie. The button is the label of the
        photograph, and the photograph appears when the reviewer asks for it — a case
        list must not pull down three images per row.
      */
      photographs: 'Photographs',
      nidFront: 'Front of identity card',
      nidBack: 'Back of identity card',
      selfie: 'Selfie',
      imageFailed: 'The photograph could not be loaded.',
      /*
        THE SELFIE'S STATUS.

        <p>Same rule as the card's: an absent result is "not checked", not "bypassed" —
        the selfie step may simply never have run.
      */
      faceResult: 'Face verification',
      faceStatus: 'Face check',
      faceStatusMatched: 'Matched',
      faceStatusNotMatched: 'Not matched',
      faceStatusBypassed: 'Bypassed',
      faceStatusUnknown: 'Not checked',
      /*
        THE ACCOUNT-OPENING FACTS.

        <p>Each one is its own block because each one is a different shape and each one
        may be absent — a tenant that asks for nominations and one that does not produce
        different records, and a reviewer has to be able to tell "not asked" from
        "the data is missing".
      */
      customerInformation: "Customer's information",
      accountType: 'Account type',
      accountInformation: 'Account information',
      nomineeInformation: 'Nominees',
      noNomineeInformation: 'No nominees were recorded.',
      nominee: 'Nominee',
      serviceEnrollment: 'Services',
      noServiceEnrollment: 'No service choices were recorded.',
      chosen: 'Chosen',
      failedAt: 'The journey failed at {step}.',
      reviewers: 'Reviewers',
      noReviewers: 'Nobody has reviewed this case yet.',
      role: 'Role',
      action: 'Action',
      reviewer: 'Reviewer',
      reasonCode: 'Reason code',
      decidedAt: 'Decided at',
      trail: 'Decision trail',
      emptyTrail: 'The decision trail is empty.',
      decision: 'Decision',
      noReasonCode: 'No reason code',
      comment: 'Comment for the case file',
      commentHint: 'This comment stays in the case file. The customer is told the reason code, not this text.',
      approve: 'Approve',
      reject: 'Reject',
      confirmReject: 'Reject this case with the reason code {code}? The customer is told, and the case cannot be reopened.',
      shortcutHint: 'Shortcuts: {approve} to approve, {reject} to reject.',
      needsToken: 'Your staff token is required to record a decision.',
      approved: 'Approved. The case is now {status}.',
      rejected: 'Rejected. The case is now {status}.',
      recorded: 'The server recorded the decision against your token’s identity.',
      reasonCodesFromServer: 'The reason codes were loaded from the server.',
      reasonCodesFallback: 'The server could not be reached, so the built-in reason code list is shown. It must match the server’s enum.',
      /*
       * THE NOTE THAT REPLACES THE DECISION CONTROLS FOR AN ADMINISTRATOR.
       *
       * <p>The server refuses a decision from an administrator with a 403. The page
       * agrees with the server and shows no button — and this sentence says why, so an
       * administrator reading a case is not left wondering whether they are meant to
       * decide it.
       */
      readOnlyNote:
        'You are reading this case. An administrator may not approve or reject it — that is the reviewer’s decision, and the server refuses it.',
    },

    status: {
      PENDING_MAKER: 'Waiting for the maker',
      PENDING_CHECKER: 'Waiting for the checker',
      ACCEPTED: 'Accepted',
      REJECTED: 'Rejected',
      IN_PROGRESS: 'In progress',
      FAILED: 'Failed',
      ABANDONED: 'Abandoned',
    },

    risk: {
      LOW: 'Low',
      MEDIUM: 'Medium',
      HIGH: 'High',

      /*
        THE RISK SECTION.

        <p><strong>THREE GRADES, NOT FOUR.</strong> The contract's RiskGrade is LOW,
        MEDIUM and HIGH, and the database refuses any other value. There is no
        CRITICAL — offering one in a filter would put a reviewer in front of a list
        that can never be filled, and they would read the empty result as "there are
        no critical cases".
      */
      sectionTitle: 'Risk',
      loading: 'Loading the risk score…',
      loadFailed: 'The risk score could not be loaded.',
      unavailable: 'The risk score is not available.',
      notScored: 'No risk score yet for this case.',
      totalScore: 'Total score',
      level: 'Risk level',
      sourceLabel: 'Score source',
      breakdownTitle: 'How the score was reached',
      columnFactor: 'Factor',
      columnValue: 'Customer value',
      columnPoints: 'Points',
      columnWeight: 'Weight',
      columnSubtotal: 'Subtotal',
      notCollected: 'Not collected',
      matrixVersion: 'Scored under risk matrix version {version}.',
      adjusted: 'Adjusted by a reviewer.',
      adjustedFrom:
        'The platform scored {originalGrade} ({originalScore}); the reviewer set {adjustedGrade}.',
      reason: 'Reason',
      adjustedBy: 'Changed by',
      source: {
        AUTOMATIC: 'Automatic (calculated on submit)',
        ADJUSTED: 'Adjusted by a reviewer',
        NOT_SCORED: 'Not scored',
      },
    },
  },

  admin: {
    title: 'Administration',

    /*
     * THE BANK'S NAME, ABOVE THE CONSOLE.
     *
     * <p><strong>THIS IS A LABEL FOR THE NAME, NOT THE NAME ITSELF.</strong> The bank's
     * name comes from the server — it is the bank's own — so it is never written here.
     */
    bankName: {
      label: 'Your bank',
      /*
       * A MAKER OR A CHECKER WITH NO BRANCH.
       *
       * <p><strong>THIS IS A FACT THE BANK CAN FIX, NOT A BROKEN SCREEN.</strong> A maker
       * who has not been assigned to a branch yet still signs in and still works — they
       * simply have no queue to be routed to. The line says so in words, so they know to
       * ask their administrator rather than to think the console has failed.
       */
      noBranch: 'No branch assigned',
      /*
       * THE HEADER'S OWN WAIT, AND ITS OWN FAILURE.
       *
       * <p><strong>NEITHER ONE BLOCKS THE PAGE.</strong> The role and the branch are a
       * convenience on top of a console that works without them. A failed read shows a
       * small retry here, in the header — not an error banner across every page of the
       * console, and not a page that stops working.
       */
      loadingProfile: 'Loading your details…',
      profileFailed: 'Your role and branch could not be loaded.',
    },

    /*
     * THE ADMIN CONSOLE'S STRINGS.
     *
     * <p><strong>TWO TIERS, ONE CATALOGUE.</strong> The platform tier manages every bank;
     * the tenant tier manages one. They share a namespace because they share a console
     * frame, and because splitting them would mean the shell's labels lived somewhere
     * different from the panels'.
     */
    nav: {
      label: 'Administration sections',
      tenants: 'All banks',
      staff: 'Staff',
      // THE REVIEW QUEUE IS THE REVIEWER'S WORKING PAGE, AND IT IS NAMED FOR WHAT IT IS.
      // The administrator's read-only monitoring console is a DIFFERENT page with a
      // different name — "Requests" — because two links that both said "Requests" would
      // be two links a user could not tell apart.
      review: 'Review queue',
      requests: 'Requests',
      kycSteps: 'KYC steps',
      riskMatrix: 'Risk matrix',
      branches: 'Branches',
      // The webhook is named after WHAT IT IS, not after what it does. "Webhooks" in the
      // nav, and the page itself says what it is for.
      webhook: 'Webhook',
      startSession: 'Start session',
    },

    /*
     * THE TENANT ADMINISTRATOR'S "START SESSION" PAGE.
     *
     * <p><strong>THE NOTE IS THE POINT OF THE PAGE.</strong> An administrator is about to
     * hand a live link to a customer — over SMS, over a message, or on paper — and the
     * sentence under the button tells them what the link is for and that it is for one
     * customer. Without it, an administrator has no way to know whether the link is
     * reusable.
     */
    startSession: {
      heading: 'Start a customer verification',
      intro:
        'Create a link and send it to your customer. It works for one customer, and it expires.',
      reference: 'Customer reference',
      referencePlaceholder: 'Optional — leave blank and the platform will generate one',
      referenceNote:
        "Your own file reference for this customer. It is what your bank will see on the case.",
      create: 'Create link',
      createFailed: 'The link could not be created.',
      sendNote: 'Send this link to the customer. It works for one customer.',
      linkHeading: 'Link created',
      linkNote: 'Send this link to the customer. It works for one customer.',
      link: 'Link',
      expires: 'Expires at',
      copy: 'Copy link',
      copied: 'Copied',
      open: 'Open in new tab',
      /*
       * THE CUSTOMER WILL BE ASKED FOR A BRANCH, AND THIS BANK HAS NONE TO OFFER.
       *
       * The link is about to be handed to a real person, and the one thing that will
       * stop them is the branch step. So the message is here, where the link is made.
       */
      noBranchWarning:
        'Add at least one branch before starting customer sessions. A customer is asked which district and which thana they are in, and a branch with no district and no thana cannot be offered.',
    },

    tenants: {
      heading: 'All banks',
      create: 'Onboard a bank',
      cancel: 'Cancel',
      name: 'Bank name',
      environment: 'Environment',
      status: 'Status',
      contactEmail: 'Contact email',
      adminEmail: "First administrator's email",
      adminEmailNote:
        'They receive an invitation and set their own password. The invitation token is shown once.',
      /*
       * THE DUPLICATE ADDRESS REFUSAL.
       *
       * The API refuses an address that any bank already holds, and it refuses without
       * naming the owning bank — so this sentence says what to do and nothing more.
       */
      adminEmailTaken: 'This email is already in use. Use a different email.',
      identifier: 'Identifier',
      empty: 'No banks have been onboarded yet.',
      loadFailed: 'The list of banks could not be loaded.',
      createFailed: 'The bank could not be onboarded.',
      inviteShown: 'Invitation issued',
      inviteShownBody:
        'Give this invitation token to the first administrator in person. It is not shown again.',
      /*
       * THE BANK'S ADMINISTRATORS, UNDER THE BANK.
       *
       * <p>The platform tier's reset-key duty is to a bank's administrator, and the bank
       * row is where the platform already looks for them. So the bank expands to show its
       * administrators, and each one carries the action that issues their key.
       */
      showAdministrators: 'Show administrators',
      hideAdministrators: 'Hide administrators',
      noAdministrators: 'This bank has no administrator yet.',
      staffLoadFailed: "This bank's administrators could not be loaded.",
      generateResetKey: 'Generate password reset key',
      resetKeyFailed: 'The password reset key could not be generated.',
      actions: 'Actions',

      /*
       * THE BANK'S STANDING — ACTIVE OR DEACTIVATED.
       *
       * <p><strong>THE DATABASE SAYS SUSPENDED; THE CONSOLE SAYS DEACTIVATED.</strong> The
       * stored value was not renamed, because the column's CHECK constraint has always said
       * ACTIVE / SUSPENDED and widening it would mean rewriting history. "Deactivated" is
       * what a bank administrator reads, so the badge shows that and the raw enum never
       * reaches the screen.
       */
      statusActive: 'Active',
      statusDeactivated: 'Deactivated',

      /*
       * THE TWO ACTIONS.
       *
       * <p><strong>THE LABELS NAME THE ACT, NOT THE STATE.</strong> A bank in service
       * offers "Deactivate"; a bank out of service offers "Activate". A button labelled
       * with the state would have to change its meaning when the state changed.
       */
      deactivate: 'Deactivate',
      activate: 'Activate',
      deactivateTitle: 'Deactivate this bank',
      activateTitle: 'Activate this bank',
      confirmBody:
        'This changes what the bank may do. Nothing about the bank is deleted, and the change can be undone.',

      /*
       * THE CONSEQUENCE, STATED FOR THE PEOPLE.
       *
       * <p><strong>THE SENTENCE THAT MATTERS IS ABOUT THE STAFF.</strong> An
       * administrator's question is not "what does the row say" — it is "what happens to
       * the people". So the dialog says that they still sign in, still work the cases in
       * their queue, and cannot start a new journey.
       */
      deactivateConsequence:
        "The bank's staff will still be able to sign in, and its makers and checkers will still be able to review the cases already in their queue. The bank will not be able to start a new customer verification.",
      activateConsequence:
        'The bank will be able to start new customer verifications again. Its staff, its cases and its history were never removed, so nothing is being recreated.',

      /*
       * THE CONFIRM BUTTONS.
       *
       * <p><strong>THEIR NAMES DIFFER FROM THE ROW BUTTONS' NAMES ON PURPOSE.</strong> If
       * both were called "Deactivate", the page would carry two buttons with the same
       * accessible name, and a reader looking for one of them would find two.
       */
      confirmDeactivate: 'Deactivate bank',
      confirmActivate: 'Activate bank',

      /*
       * THE NOTICES.
       *
       * <p><strong>THEY NAME THE BANK.</strong> A notice that says "the bank was
       * deactivated" says that something happened and not to what.
       */
      deactivatedTitle: 'Bank deactivated',
      deactivatedBody: '{name} cannot start new customer verifications. Nothing was deleted.',
      activatedTitle: 'Bank activated',
      activatedBody: '{name} can start new customer verifications again.',
      statusChangeFailed: "The bank's standing could not be changed.",

      /*
       * THE ERASURE — PERMANENT DELETION.
       *
       * <p><strong>IT IS A THIRD ACTION, SEPARATE FROM THE OTHER TWO.</strong> Activate,
       * deactivate and delete are three different operations with three different
       * consequences, and the console offers all three as separate buttons rather than
       * one button that changes meaning.
       */
      delete: 'Delete',
      deleteTitle: 'Delete this bank permanently',

      /*
       * THE IRREVERSIBLE-OPERATION WARNING.
       *
       * <p><strong>IT IS SPELLED OUT, NOT IMPLIED.</strong> "Delete" is a word people click
       * without reading; the sentence below is the one that tells them what is actually
       * about to happen, and it lists the things that are about to stop existing.
       */
      deleteWarning: 'This operation is permanent and irreversible.',
      deleteWarningBody:
        'Deleting this tenant bank will permanently remove all associated users, End User information, eKYC requests, session records, configurations, and other tenant-specific data.',

      /*
       * THE TYPED CONFIRMATION.
       *
       * <p><strong>THE ADMINISTRATOR HAS TO TYPE THE BANK'S NAME.</strong> A confirmation
       * button is clicked without being read; typing a name is not. The server enforces
       * this too — a direct API call without the right name is refused and the bank
       * survives — so this input is a convenience and not the guarantee.
       */
      deleteConfirmPrompt: 'Type the bank’s exact name to confirm:',
      deleteConfirmPlaceholder: 'Bank name',
      deleteConfirmMismatch: 'The name does not match. Type it exactly as it appears above.',

      /*
       * THE CONFIRM BUTTON.
       *
       * <p><strong>ITS NAME DIFFERS FROM THE ROW BUTTON'S NAME ON PURPOSE.</strong> If both
       * were called "Delete", the page would carry two buttons with the same accessible
       * name, and a reader looking for one of them would find two.
       */
      confirmDelete: 'Delete permanently',

      /*
       * THE NOTICES.
       *
       * <p><strong>THEY NAME THE BANK.</strong> The bank is gone, so the name is all that
       * is left of it — and the administrator is about to go and tell somebody.
       */
      deletedTitle: 'Bank deleted',
      deletedBody: '{name} and everything it owned has been permanently deleted.',
      deleteFailed: 'The bank could not be deleted.',
      deleteIrreversible: 'This cannot be undone.',
    },

    /*
     * THE RESET KEY MODAL.
     *
     * <p><strong>WHY THE KEY IS SHOWN IN A MODAL AND NOT IN A NOTICE.</strong> Only the
     * key's hash is stored, so the modal is the one and only moment the key exists in
     * readable form. A notice at the top of the page would scroll away — and a key that
     * has scrolled away is a key that has to be issued again.
     */
    resetKey: {
      title: 'Password reset key',
      keyLabel: 'Reset key',
      forLabel: 'For',
      rolesLabel: 'Roles',
      expiresLabel: 'Expires at',
      handOver:
        'Give this key to the person it belongs to, in person. It works once, and it stops working when the time above passes.',
      copy: 'Copy the key',
      copied: 'Copied',
      close: 'Close',
    },

    staff: {
      heading: 'Staff',
      invite: 'Invite a staff member',
      cancel: 'Cancel',
      email: 'Email address',
      /*
       * THE DUPLICATE ADDRESS REFUSAL.
       *
       * The API refuses an address that any bank already holds, and it refuses without
       * naming the owning bank — so this sentence says what to do and nothing more.
       */
      emailTaken: 'This email is already in use. Use a different email.',
      role: 'Role',
      roleNote:
        'A maker prepares a case and a checker decides it. They must be two different people.',
      status: 'Status',
      lastLogin: 'Last sign-in',
      actions: 'Actions',
      empty: 'There is no staff on this list yet.',
      loadFailed: 'The staff list could not be loaded.',
      inviteFailed: 'The invitation could not be issued.',
      deactivateFailed: 'The staff member could not be removed.',
      deactivate: 'Remove',
      inviteShown: 'Invitation issued',
      inviteShownBody:
        'Give this invitation token to the new staff member in person. It is not shown again.',
      /*
       * THE BULK ADDITION.
       *
       * A bank onboarding a department needs to invite many people at once, so the
       * console has a second door: a list of rows, each an address and a role.
       */
      bulkInvite: 'Add several at once',
      bulkInviteHeading: 'Add several staff members at once',
      bulkInviteNote:
        'Add one address and role per row, then send them all together. Each person gets their own invitation token.',
      bulkAddRow: 'Add another row',
      bulkRemoveRow: 'Remove this row',
      bulkRowsEmpty: 'There is no row to fill in. Add one first.',
      bulkSubmit: 'Send the invitations',
      bulkFailed: 'The invitations could not be sent.',
      bulkIssued: 'Invitations issued',
      bulkIssuedBody:
        'Give each invitation token to the person it belongs to, in person. They are not shown again.',
      bulkFailures: 'These were not sent',
      /*
       * THE LAST-ADMINISTRATOR REFUSAL.
       *
       * The API refuses with the code `client.last_tenant_admin`, and this page shows its
       * own sentence for it — the server's is in English, and this page is not.
       */
      lastAdmin:
        'This is the last administrator of the bank. Appoint another administrator before removing this one.',
      roleAdminNote:
        'A bank administrator can hire and remove staff. Appoint one before removing the last one.',
      /*
       * THE BRANCH A STAFF MEMBER IS HIRED AT.
       *
       * A maker and a checker work a queue, and a queue with no branch is a queue nobody
       * can be routed to. So the branch is asked for, and only the branches the bank
       * currently offers are offered — a closed branch takes no customers, so a maker
       * hired there would have an empty queue forever.
       */
      branch: 'Branch',
      branchChoose: 'Choose a branch',
      branchNote:
        'A maker or a checker works at one branch. The cases they review are the ones raised there.',
      /*
       * MOVING SOMEBODY TO ANOTHER BRANCH.
       *
       * A maker hired at one branch may be moved to another — a transfer, a promotion, a
       * branch that lost its reviewer. The move is offered only to the people who work a
       * queue, because an administrator belongs to the whole bank and has no branch to be
       * moved to.
       */
      changeBranch: 'Change branch',
      saveBranch: 'Save branch',
      branchChangeFailed: 'The branch could not be changed.',
      branchNoneOpen:
        'This bank has no open branch. Open a branch before hiring a maker or a checker.',
      /*
       * THE PASSWORD RESET KEY.
       *
       * <p>A tenant administrator may hand a maker or a checker a way back into their
       * account. The key is shown once, and the administrator gives it to the person it
       * belongs to, in person.
       */
      generateResetKey: 'Generate password reset key',
      resetKeyFailed: 'The password reset key could not be generated.',
    },

    /*
     * THE ADMINISTRATOR'S READ-ONLY MONITORING CONSOLE.
     *
     * <p><strong>THE PAGE READS AND DECIDES NOTHING.</strong> An administrator may see
     * every request the bank has, but they may not act on one — the server refuses a
     * decision from an administrator with a 403, so the page carries no decision control
     * and says so where the reader will see it.
     */
    requests: {
      heading: 'Requests',
      intro:
        'Every request your bank has — waiting for the maker, waiting for the checker, accepted and rejected. You can read them here; deciding them is the reviewer’s job.',
      clearFilters: 'Clear the filters',
      filterStatus: 'Status',
      statusAll: 'All statuses',
      filterBranch: 'Branch',
      branchAll: 'All branches',
      filterFrom: 'Submitted from',
      filterTo: 'Submitted until',
      listHeading: 'The requests',
      count: '{count} on this page',
      columnStatus: 'Status',
      columnBranch: 'Branch',
      columnCustomer: 'Customer',
      columnSubmitted: 'Submitted',
      columnDecided: 'Decided',
      empty: 'No request matches these filters.',
      loadFailed: 'The requests could not be loaded.',
      previous: 'Previous',
      next: 'Next',
      page: 'Page {page}',
      detailTitle: 'The request',
      detailIntro:
        'Who acted on this request, and what happened to it. The trail is read from the server, not from the row.',
      detailFailed: 'The request could not be loaded.',
      readOnlyNote:
        'You are reading this request. An administrator may not approve or reject a request — that is the reviewer’s decision, and the server refuses it.',
    },

    /*
     * THE KYC-STEPS SETTING.
     *
     * <p><strong>THE TENANT CHOOSES WHICH STEPS RUN; THE ORDER IS FIXED.</strong> So
     * this page is a list of switches, and the copy says so — a bank administrator
     * reading "you can turn steps off" and then finding they can also reorder them
     * would be a promise the platform does not keep.
     */
    kycSteps: {
      heading: 'KYC steps',
      intro:
        'Choose which steps your customers are asked for. The order of the steps never changes.',
      required: 'Required',
      requiredNote:
        'The mobile number is how we reach the customer and how they come back to their application, so this step is always on.',
      save: 'Save the steps',
      saveNote:
        'New customers will see these steps. Customers already in progress keep their current steps.',
      saved: 'The steps were saved',
      savedBody:
        'New customers will see these steps. Customers already in progress keep their current steps.',
      loadFailed: 'The steps could not be loaded.',
      saveFailed: 'The steps could not be saved.',
      /*
       * THE TWO REFUSALS THE PAGE EXPLAINS IN ITS OWN WORDS.
       *
       * The API refuses with `client.mandatory_kyc_step_missing` and
       * `client.unknown_kyc_step`. The server's sentences are in English, and this page
       * is not — so each refusal gets its own sentence here.
       */
      mandatoryMissing: 'The mobile number verification step must stay on.',
      unknownStep: 'One of the steps is not one the platform offers.',
      /*
       * THE PHONE-ONLY JOURNEY.
       *
       * A bank that switches everything else off gets a journey that verifies a mobile
       * number and nothing else. That is the bank's decision to make, so the page does
       * not refuse it — it says what it means.
       */
      phoneOnlyTitle: 'Only the mobile number will be verified',
      phoneOnlyBody:
        'With every other step switched off, the customer is asked for nothing but their mobile number. You may save this, but the application will carry no other information.',
      /*
       * WHAT EACH STEP ACTUALLY ASKS THE CUSTOMER FOR.
       */
      descriptions: {
        PHONE_OTP:
          'We send a verification code to the customer’s mobile number and read back the answer.',
        BRANCH_DETAILS: 'The customer chooses the branch their application is filed under.',
        NID_VERIFICATION:
          'The customer photographs both sides of their national identity card, and we read the details off it.',
        FACE_VERIFICATION:
          'The customer takes a selfie, which the reviewer compares against the identity card.',
        CUSTOMER_INFORMATION:
          'The customer gives their name, their parents’ names, their date of birth and their address.',
        ACCOUNT_TYPE: 'The customer chooses what kind of account they are opening.',
        ACCOUNT_INFORMATION:
          'The customer gives the currency, the opening deposit, the mode of operation and the statements they want.',
        NOMINEE_INFORMATION:
          'The customer nominates the people who may inherit the balance.',
        SERVICE_ENROLLMENT:
          'The customer chooses the services on the account and accepts the terms.',
      },
    },

    /*
     * THE TENANT ADMINISTRATOR'S BRANCHES.
     *
     * <p><strong>THE PAGE EXPLAINS THE RULES IN THE ADMIN'S OWN WORDS.</strong> The
     * server's sentences are in English, and this page is not — so the refusal that
     * matters gets its own sentence here.
     */
    branches: {
      heading: 'Branches',
      intro:
        'These are the places your bank takes customers at. Only the open ones are offered to a customer choosing where to apply.',
      add: 'Add a branch',
      edit: 'Edit',
      code: 'Branch code',
      name: 'Name',
      nameEn: 'Name in English',
      district: 'District',
      status: 'Status',
      actions: 'Actions',
      open: 'Open',
      closed: 'Closed',
      close: 'Close',
      reopen: 'Re-open',
      save: 'Save the branch',
      cancel: 'Cancel',
      empty: 'This bank has no branches yet.',
      loadFailed: 'The branches could not be loaded.',
      saveFailed: 'The branch could not be saved.',
      actionFailed: 'The branch could not be changed.',
      /*
       * THE REFUSAL THAT HAS ITS OWN SENTENCE.
       *
       * A branch with staff assigned to it may not be closed — the maker on it would
       * have nothing to work on. The admin has to know that, not just that something
       * went wrong.
       */
      inUse:
        'This branch still has staff assigned to it. Move them to another branch before closing it.',
      /*
       * WHAT CLOSING DOES, AND WHAT IT DOES NOT.
       */
      closedTitle: 'The branch was closed',
      closedBody:
        'Customers are no longer offered this branch. The branch itself is kept, because the applications already filed under it still name it.',
      /*
       * WHY THE CODE CANNOT BE EDITED.
       *
       * The code is what the customer submits and what every application carries, so
       * changing it would orphan the applications that name it.
       */
      codeLocked:
        'The code cannot be changed once the branch exists — the applications already filed under it are named by it.',
      formIntro:
        'The code is what the customer chooses the branch by, so it must be short and readable.',
      /*
       * THE SEARCH AND THE FILTER.
       *
       * A bank's branch list grows, and an administrator who knows the branch as
       * "Dhanmondi" or as "BR-003" is looking for the same branch. The filter offers
       * only the districts this bank has a branch in — a district with no branch of
       * this bank would show an empty table, which reads as "this bank has no
       * branches" and is the opposite of the truth.
       */
      search: 'Search branches',
      filterByDistrict: 'Filter by district',
      allDistricts: 'Every district',
      noMatches: 'No branch matches that search.',
      /*
       * THE THANA, WHICH IS THE DISTRICT'S OWN THANAS.
       */
      thana: 'Thana',
      chooseDistrict: 'Choose a district',
      chooseThana: 'Choose a thana',
      chooseDistrictFirst: 'Choose a district first',
      /*
       * WHERE THE BRANCH IS, IN WORDS A CUSTOMER CAN USE.
       */
      address: 'Address',
      addressNote:
        'Optional. Shown to the customer so they can check they are going to the right place.',
      /*
       * THE LEGACY BRANCHES, AND WHY THEY ARE MARKED.
       *
       * They were seeded before the platform knew about thanas, so they are in no
       * district and no thana — and the customer, who is asked which district and
       * which thana, cannot be offered them at all. They stay in the table because
       * the applications already filed under them still name them.
       */
      setLocation: 'Set district and thana',
      /*
       * THE BANK HAS NOTHING THE CUSTOMER CAN CHOOSE.
       *
       * Every branch is either closed or has no place, so the customer reaches the
       * branch step and finds an empty picker. The administrator has to know that
       * here, not from a customer's complaint.
       */
      noOfferableTitle: 'No branch can be offered to customers yet',
      noOfferableBody:
        'Customers are asked which district and which thana they are in, so a branch with no district and no thana cannot be offered at all. Edit each branch and give it a district and a thana, or add a new branch.',
      /*
       * THE TWO PLACEMENT REFUSALS.
       *
       * Both are the administrator's own doing and both need a sentence that says
       * what to do next, rather than the server's English.
       */
      thanaNotInDistrict:
        'That thana is not in the district you chose. Pick a thana from the district, or change the district.',
      duplicateName:
        'This bank already has a branch with that name in that thana. Choose another name, or another thana.',
    },

    /*
     * THE TENANT ADMINISTRATOR'S RISK MATRIX.

     * <p><strong>THE PAGE SHOWS THE CATEGORIES AND THEIR SCORING CONFIGURATION, AND
     * NOTHING ELSE.</strong> The factor labels come from the server, in the tenant's own
     * words; these are the labels around them, and the sentences the admin reads when
     * the server refuses.
     */
    riskMatrix: {
      heading: 'Risk matrix',
      weight: 'Weight',
      missingPoints: 'Points for "not collected"',
      columnAnswer: 'Answer',
      columnPoints: 'Points',
      columnGrade: 'Risk level',
      columnFloor: 'From score',
      thresholdsHeading: 'Risk levels',
      weightTotal: 'The weights add up to {total}. They must add up to 1.00.',
      thresholdsMustNotOverlap:
        'The risk levels must start in order and must not overlap, or a score would fall into two levels at once.',
      /*
       * THE REQUIREMENT LINE — WHETHER THE CUSTOMER ANSWERS THE CATEGORY, OR THE
       * PLATFORM WORKS IT OUT. It is a fact about the platform's own catalogue, and it
       * is shown, not set.
       */
      requirementCustomerAnswered: 'Requirement: answered by the customer',
      requirementDerived: 'Requirement: derived by the platform',
      save: 'Save the matrix',
      saved: 'The risk matrix was saved',
      reset: 'Reset to the default',
      resetConfirm:
        'Reset the matrix to the platform default? Your current points, weights and levels will be replaced.',
      loadFailed: 'The risk matrix could not be loaded.',
      saveFailed: 'The risk matrix could not be saved.',
      resetFailed: 'The risk matrix could not be reset.',
      /*
       * THE SERVER'S REFUSALS, IN THE ADMIN'S OWN WORDS.
       *
       * The API refuses with `client.invalid_risk_weights`,
       * `client.invalid_risk_thresholds`, `client.incomplete_risk_factor`,
       * `client.invalid_risk_number`, `client.unknown_risk_factor`,
       * `client.unknown_risk_value` and `client.invalid_risk_matrix`. The server's
       * sentences are in English, and this page is not — so each refusal gets its own
       * sentence here.
       */
      refusalWeights: 'The weights must add up to 1.',
      refusalThresholds:
        'The risk levels must start in order and must not overlap.',
      refusalIncomplete:
        'Every factor needs a "not collected" answer, so that a question you did not ask is worth what you say it is worth.',
      refusalNumber:
        'A weight cannot be below 0 or above 1, and points cannot be below 0 or above 100.',
      refusalUnknown:
        'One of the factors or answers is not one the platform offers.',
      refusalMalformed: 'The matrix could not be read. Check that every field has a value.',
    },

    /*
     * THE TENANT ADMINISTRATOR'S WEBHOOK CONFIGURATION.
     *
     * <p><strong>THIS PAGE IS WHERE THE BANK SAYS WHERE ITS CUSTOMERS' VERDICTS GO.</strong>
     * So the strings are about what the platform will send, what it will sign, and what
     * the bank has to do — not about configuration plumbing.
     */
    webhook: {
      heading: 'Webhook configuration',
      intro:
        'Tell the platform where to deliver your customers’ accepted verifications. The platform calls your endpoint only after a checker accepts a case.',
      enableLabel: 'Deliver accepted verifications to this endpoint',
      enableNote:
        'When this is off, the platform records the acceptance but sends nothing to your endpoint.',
      urlLabel: 'Webhook URL',
      urlNote:
        'The full address your endpoint listens on. It must be HTTPS, and it must not point at a private network, a loopback address, or the cloud’s own metadata service.',
      secretLabel: 'Signing secret',
      secretPlaceholder: 'Leave blank to keep the current secret',
      secretNote:
        'The platform signs every delivery with this secret. Leave it blank to keep the one you already have — to change it, use “Rotate secret” below.',
      secretConfigured: 'A signing secret is configured.',
      save: 'Save configuration',
      saveNote:
        'The platform checks the address again each time it delivers, so an endpoint that starts resolving somewhere private will be refused.',
      rotate: 'Rotate secret',
      saved: 'The webhook configuration was saved',
      savedBody:
        'The platform will deliver accepted verifications to this endpoint from now on.',
      rotated: 'The signing secret was rotated',
      rotatedBody:
        'This is the only time the platform will show it. Give it to your integration team now — deliveries signed with the new secret will not verify against the old one.',
      loadFailed: 'The webhook configuration could not be loaded.',
      saveFailed: 'The webhook configuration could not be saved.',
      rotateFailed: 'The signing secret could not be rotated.',
      notConfigured:
        'There is no webhook endpoint yet. Save an endpoint URL first, then rotate its secret.',
      urlRefused:
        'The platform will not deliver to that address. It must be a public HTTPS address — not a loopback, private or reserved address, and not the cloud’s metadata service.',
      secretInvalid: 'The signing secret must not be blank.',

      statusHeading: 'Delivery status',
      statusIntro:
        'What the platform has delivered to your endpoint, and when.',
      lastSuccess: 'Last successful delivery',
      lastFailure: 'Last failed delivery',
      successCount: 'Deliveries accepted',
      failureCount: 'Deliveries failed',
      never: 'Never',

      logHeading: 'Delivery log',
      logIntro:
        'What was delivered and how it went. This log never shows the customer’s data or your signing secret.',
      logLoadFailed: 'The delivery log could not be loaded.',
      logEmpty: 'Nothing has been delivered yet.',
      logEventId: 'Event',
      logStatus: 'Status',
      logAttempts: 'Attempts',
      logLastAttempt: 'Last attempt',
      logHttpStatus: 'HTTP status',
      logNextRetry: 'Next retry',
      logError: 'Error',
      logActions: 'Actions',
      retry: 'Retry',
      previous: 'Previous',
      next: 'Next',
      none: '—',

      status: {
        PENDING: 'Pending',
        PROCESSING: 'Processing',
        DELIVERED: 'Delivered',
        FAILED: 'Failed',
      },

      docs: {
        heading: 'Integration guide',
        intro:
          'What the platform sends to your endpoint, and what your endpoint has to do with it.',
        triggerHeading: 'When the platform calls your endpoint',
        triggerBody:
          'Only when a checker accepts a case. The platform does not call your endpoint when a customer submits, when a maker reviews, or when a checker rejects a case.',
        requestHeading: 'The request',
        requestBody:
          'The platform POSTs a JSON document to the URL you configured. Every delivery carries these headers.',
        requestMethod:
          'The platform sends the document to the URL you configured.',
        headerEvent: 'the event’s name, for example ekyc.accepted.',
        headerEventId:
          'the event’s id. This is your idempotency key — a delivery you have already processed is one you have already seen.',
        headerTimestamp:
          'the moment the delivery was made, in epoch milliseconds. Refuse anything more than five minutes old.',
        headerSignature:
          'the hex-encoded HMAC-SHA256 of the request body. See the verification steps below.',
        verifyHeading: 'Verifying a delivery',
        verifyBody:
          'Verify the signature before you trust the body. A delivery you cannot authenticate is a delivery you must not act on.',
        verifyStep1:
          'Read the raw request body, byte for byte, exactly as it arrived. Do not re-serialise the JSON — a re-serialisation changes the bytes and the signature will not match.',
        verifyStep2:
          'Compute HMAC-SHA256 over those bytes, using your signing secret as the key.',
        verifyStep3:
          'Hex-encode the result and compare it to the signature header, using a constant-time comparison.',
        verifyStep4:
          'Refuse the delivery if the timestamp header is more than five minutes from now — that is a replayed delivery.',
        payloadHeading: 'The document',
        payloadBody:
          'The body is a versioned JSON document. The fields below are the ones the platform sends.',
        stepsHeading: 'Optional steps',
        stepsBody:
          'Your configuration decides which steps a customer is asked for. The document says which of them were asked, and which were answered.',
        stepCompleted:
          'COMPLETED — the step was asked and the customer answered. Its data is in the “data” field.',
        stepNotCompleted:
          'NOT_COMPLETED — the step was asked but the customer has not answered it. Its data is null.',
        stepNotApplicable:
          'NOT_APPLICABLE — the step was not asked at all, because it was switched off for that customer’s journey. Its data is null. This is different from NOT_COMPLETED: a missing answer and a question never asked are not the same fact.',
        responseHeading: 'What to send back',
        responseBody:
          'Any 2xx status means the delivery was accepted and will not be sent again. Anything else — including a 5xx — means the platform will retry.',
        retryHeading: 'Retries',
        retryBody:
          'The platform retries a delivery that did not succeed: after one minute, five minutes, thirty minutes, two hours and twelve hours, five attempts in all. A delivery that fails all five is marked failed and its payload is parked for manual retry. Each attempt carries the same event id and the same body, so a retry is never a second decision.',
        idempotencyHeading: 'Idempotency',
        idempotencyBody:
          'Treat the event id as your idempotency key. The platform delivers at least once, and the same event can arrive more than once. If you have already processed an event id, acknowledge it and do not act on it again — a customer who is onboarded twice is a customer who is told twice.',
      },
    },
  },

  flow: {
    title: 'Verification journey',
    welcome: 'Let us verify your identity',
    /*
      THE CONTINUATION KEYS.

      "Resume application" is the "come back later" path: the customer gives their phone
      number, gets a code, and picks their journey back up where they left it — with the
      steps they already completed not asked again.
    */
    resumeContinue: {
      /*
        THE START VIA THE BANK'S LINK.

        The customer does NOT start an application here — the bank's administrator sends
        them a link, and the link is the only way in. So the line is there to say where the
        customer should go if they have no link in front of them, and it is a line and
        not a button, because there is nothing on this page that can start a journey.
      */
      startViaBank: 'To start a new KYC, use the link your bank sent you.',
      /*
        THE MULTI-BANK CHOICE.

        A number can have an unfinished application in more than one bank. The customer
        chooses the BANK, and the list carries the bank's display name only — no
        customer reference, no session id, no phone number. The banks named are the ones
        this number has something in, and no others.
      */
      chooseBankTitle: 'Choose the bank to continue with',
      chooseBankHint:
        'This mobile number has an unfinished application in more than one bank. Choose the one you want to continue.',
      continueInBank: 'Continue',
      noBankChosen: 'Choose a bank to continue.',
      /*
        THE TWO SCREENS OF THE RESUME PATH.

        <p><strong>WHY THERE ARE TWO AND NOT ONE FORM WITH BOTH FIELDS.</strong> The code
        does not exist until the platform has sent it, and the platform sends it only when
        the customer gives the number. So the number comes first, on its own screen, and
        the code is asked for on the next one — a single form with both fields would let a
        customer type a code nobody sent them, and then refuse it and tell them it was
        wrong, when the real problem was that it had never been sent.
      */
      phoneTitle: 'Enter your mobile number',
      phoneHint:
        'We will send a verification code to this number so you can pick your application up where you left it.',
      sendOtp: 'Send OTP',
      verifyTitle: 'Enter the verification code',
      verifyHint: 'We sent a {length}-digit code to your mobile number. Enter it below.',
      verifyOtp: 'Verify OTP',
      backToPhone: 'Use a different number',
    },
    stepUnknown: 'This step is not available yet. Please contact the branch.',
    /*
      THE NAVIGATION KEYS.

      <p><strong>WHY THESE EXIST.</strong> The customer moving between steps used to
      happen without a word — the screen changed and nothing said why. A customer who
      pressed Back and saw the phone page again had no way to tell whether the app had
      broken or whether they were meant to be there. These keys say what happened.
    */
    navigation: {
      resumed: 'You are already done with this step. Taking you back to where you were.',
      savedAnswerRestored: 'Your earlier answer has been filled in. You can change it.',
      submitting: 'Sending your answer…',
    },
    steps: {
      PHONE_OTP: 'Mobile number verification',
      ID_VERIFICATION: 'Identity document verification',
      LIVENESS: 'Liveness check',
      FACE_MATCH: 'Face match',
      QUESTIONNAIRE: 'Questionnaire',
      NID_VERIFICATION: 'National identity card verification',
      FACE_VERIFICATION: 'Face verification',
      PROOF_OF_ADDRESS: 'Proof of address',
      E_SIGNATURE: 'Signature',
      EMAIL_OTP: 'Email verification',
      BRANCH_DETAILS: 'Branch selection',
      CUSTOMER_INFORMATION: 'Your personal information',
      ACCOUNT_TYPE: 'Account type',
      ACCOUNT_INFORMATION: 'Account information',
      NOMINEE_INFORMATION: 'Nominee information',
      SERVICE_ENROLLMENT: 'Services and terms',
    },
    otp: {
      title: 'We sent a verification code to your mobile number',
      phoneDescription: 'We sent a {length}-digit code to {phone}.',
      emailDescription: 'We sent a {length}-digit code to {email}.',
      code: 'Verification code',
      send: 'Send code',
      resend: 'Resend',
      resendIn: 'You can resend in {seconds} seconds.',
      verify: 'Verify',
      invalidCode: 'The code is not correct. Enter it again, or request a new code.',
      expired: 'The code has expired. Request a new code and start again.',
      /*
        THE SEND FAILED, AND THE CLIENT DOES NOT KNOW WHY.

        <p>The server's own codes each carry their own message, and the client asks for
        it by code. This is the fallback for a code the client does not recognise — the
        customer is told the code could not be sent, and that is TRUE, without the app
        showing a raw identifier or an internal sentence.
      */
      sendFailed: 'The code could not be sent. Check the number and try again.',
    },
    camera: {
      starting: 'Starting the camera...',
      unavailable:
        'The camera could not be used. Allow camera access in your browser settings, then try again.',
    },
    document: {
      uploadTitle: 'Take a photo of your identity document',
      uploadDescription: 'Take a photo of the front of your identity document.',
      takePhoto: 'Take the photo',
      cameraLabel: 'Your identity document',
      frameGuide: 'Keep the whole document inside the frame',
      retake: 'Take again',
      usePhoto: 'Use this photo',
      photoTaken:
        'The photo has been taken. Send it and we will read the details from your document.',
      qualityFailed: 'The photo quality was not good enough. Please take it again.',
      blurry: 'The photo is blurry. Hold the phone still and take it again.',
      glare: 'There is glare on the photo. Take it somewhere the light does not fall directly on it.',
      tooBright: 'The photo is too bright. Take it out of direct sunlight.',
      tooDark: 'The photo is too dark. Take it somewhere with more light.',
      lowContrast: 'The writing on the photo is not clear enough. Take it in better light.',
      documentCutOff: 'One edge of the document is outside the photo. Move the phone back a little.',
      documentNotDetected:
        'The document could not be found. Take the photo on a flat, plain surface.',
    },
    /*
      THE NID STEP'S OWN COPY.

      <p><strong>WHY THE NID STEP HAS ITS OWN NAMESPACE AND DOES NOT REUSE THE
      DOCUMENT'S.</strong> The two steps photograph different things — an identity
      document and a national identity card — and their copy names the thing being
      photographed. "Your identity document" is not true of a NID card, so reusing the
      document's words here would tell the customer to photograph the wrong thing.

      <p><strong>AND WHY THE DEV BYPASS IS NAMED RATHER THAN HIDDEN.</strong> The button
      submits a stand-in result so a journey can be walked through without a camera. It
      says what it does, because a customer who sees a button that lies about what it
      does will press it and expect a photo to have been taken.
    */
    /*
      THE ACCOUNT-OPENING STEPS' OWN COPY.

      <p><strong>WHY THESE FIVE STEPS HAVE A NAMESPACE OF THEIR OWN.</strong> They are the
      steps a customer opens an account with, and their copy is about an account — a
      deposit, a nomination, a share of the balance. The namespace says so, and the
      five steps' own words stay together rather than being scattered through the flow
      namespace beside the camera and the OTP.
    */
    account: {
      next: 'Continue',
      yes: 'Yes',
      no: 'No',
      chooseOne: 'Please choose one',
      required: 'This must be filled in.',
      invalid: 'This is not in the right form. Please check it.',
      sameAsPresentApplied: 'Your permanent address is the same as your present address.',
      stepUnavailable:
        'This step is not available right now. Please go back and try again, or contact your bank.',
      customerInformation: {
        description:
          'Tell us about yourself. We have filled in what we read from your identity card — please check it and correct anything that is wrong.',
      },
      accountType: {
        label: 'Which kind of account do you want?',
        description: 'Choose the kind of account you want to open.',
      },
      accountInformation: {
        description: 'Tell us how the account should work.',
        currency: 'Currency',
        initialDeposit: 'Opening deposit',
        maximum: 'The most we can accept is {maximum}.',
        modeOfOperation: 'Who will operate the account?',
      },
      nominee: {
        description:
          'Name the people who will inherit the balance if something happens to you. Their shares must add up to {required} per cent.',
        title: 'Nominee {index}',
        fullName: 'Full name',
        relationship: 'Relationship to you',
        dateOfBirth: 'Date of birth',
        nidOrBirthCertificateNo: 'NID or birth certificate number',
        address: 'Address',
        sharePercentage: 'Share of the balance (per cent)',
        guardianName: "Guardian's name",
        guardianRelationship: "Guardian's relationship",
        add: 'Add another nominee',
        remove: 'Remove this nominee',
        total: 'Total share: {total} of {required} per cent',
        totalHint: 'The shares must add up to {required} per cent.',
        totalMismatch:
          'The shares add up to {total} per cent. They must add up to {required} per cent.',
        minimum: 'You must name at least {count} nominee.',
        maximum: 'You can name at most {count} nominees.',
        guardianRequired:
          'A nominee under 18 needs a guardian named. Please fill in the guardian details.',
      },
      serviceEnrollment: {
        description: 'Choose the services you want on this account.',
      },
    },
    nid: {
      uploadTitle: 'Take photos of your national identity card',
      uploadDescription: 'Take a photo of the front of your national identity card.',
      bothSidesDescription:
        'We need both sides of your card — the front and the back. Take them one at a time.',
      frontLabel: 'Front of your identity card',
      backLabel: 'Back of your identity card',
      takeSide: 'Take the {side}',
      takePhoto: 'Take the photo',
      cameraLabel: 'Your national identity card',
      frameGuide: 'Keep the whole card inside the frame',
      retake: 'Take again',
      usePhoto: 'Use this photo',
      photoTaken: 'The photo has been taken.',
      uploaded: 'The photo has been received.',
      bothSidesNeeded: 'Please photograph both sides of your card.',
      cancelSide: 'Go back',
      submit: 'Send the photos',
      uploadFailed: 'The photo could not be sent. Please try again.',
      qualityFailed: 'The photo quality was not good enough. Please take it again.',
      devBypass:
        'No camera? Continue without a photo (for testing). We will still check the card.',
      /*
        THE CARD'S OWN QUALITY VOCABULARY.

        <p><strong>WHY THE NID STEP NEEDS ITS OWN REASON MESSAGES AND CANNOT REUSE THE
        DOCUMENT'S.</strong> The step's own guide says "Keep the whole CARD inside the frame",
        and the reason messages said "one edge of the DOCUMENT is outside the photo" — the
        screen contradicting itself, and naming a thing the customer was not holding. So the
        card has its own vocabulary, and the two reasons that name the object say CARD.

        <p><strong>AND WHY THE PHOTOGRAPH-LEVEL ONES ARE THE SAME WORDS AS THE DOCUMENT'S.</strong>
        "The photo is blurry" and "the photo is too dark" describe the PHOTOGRAPH, not the
        thing photographed, and a customer's photograph of their card really is blurry.
      */
      blurry: 'The photo is blurry. Hold the phone still and take it again.',
      glare:
        'There is glare on the photo. Take it somewhere the light does not fall directly on it.',
      tooDark: 'The photo is too dark. Take it somewhere with more light.',
      tooBright: 'The photo is too bright. Take it out of direct sunlight.',
      lowContrast: 'The writing on the card is not clear enough. Take it in better light.',
      cardCutOff: 'One edge of the card is outside the photo. Move the phone back a little.',
      cardNotDetected: 'The card could not be found. Take the photo on a flat, plain surface.',
    },
    fieldReview: {
      title: 'Check the details on your document',
      description:
        'These are the details read from your photo. Correct anything that is wrong — the original reading is kept on record, so you will still see it after you correct it.',
      summary:
        'Some details could not be read clearly. Check them against your document and correct them, or leave them if they are right.',
      checkThisField: 'We could not read this clearly. Please check it against your document.',
      criticalField: 'This detail is important',
      originalValue: 'What we read first',
      highRiskNotice:
        'Correcting an important detail flags your application as high risk, and a bank representative will review it before a decision is made. This is normal — correcting a detail we misread is exactly what we want you to do.',
      submit: 'Submit the corrections',
      noFields:
        'We could not read any details from the document. Take the photo again, or contact the branch.',
      rulesTitle: 'The rules for a correction',
      ruleNotEmpty: 'A detail cannot be left empty.',
      ruleDate:
        'A date of birth must be after 1900 and on or before today. Write it as 15.01.1990.',
      ruleDocumentNumber:
        'A document number must be made of letters and numbers, written exactly as it appears on the document.',
      fullName: 'Name',
      dateOfBirth: 'Date of birth',
      documentNumber: 'Document number',
      nationality: 'Nationality',
      fatherName: "Father's name",
      motherName: "Mother's name",
      dateOfExpiry: 'Expiry date',
      address: 'Address',
      errorEmpty: 'This detail cannot be left empty. Write what is on the document.',
      errorInvalidDate:
        'That date could not be read. Write it as 15.01.1990 — day, month, then year.',
      errorImplausibleDate:
        'That date cannot be right. Write the date of birth exactly as it appears on the document.',
      errorInvalidDocumentNumber:
        'That document number does not look right. Write the number exactly as it appears on the document.',
    },
    face: {
      title: 'Face match',
      description: 'Look at the camera.',
      livenessPrompt: 'Keep your face inside the frame',
      blinkPrompt: 'Blink once',
      turnPrompt: 'Turn your head to one side',
      capturing: 'Capturing...',
      measuring: 'Checking your challenge...',
      motionDetected: 'Your challenge was detected',
      submitLiveness: 'Complete the liveness check',
      whyLiveness:
        'We ask this to confirm that you are really you. It is compared with the photo on your identity document, so that nobody else can use your identity.',
      takeSelfie: 'Take the selfie',
      selfieTaken: 'Your photo has been taken.',
      selfieUnclear:
        'The photo is not clear. Face the camera in a well-lit place, keep your face inside the frame, and take it again.',
      blurry: 'The photo is blurry. Hold the phone still and take it again.',
      glare: 'There is glare on the photo. Turn away from the light and take it again.',
      tooDark: 'The photo is too dark. Move somewhere with more light and take it again.',
      tooBright: 'The photo is too bright. Move out of direct light and take it again.',
      lowContrast:
        'Your face is not clear in the photo. Move somewhere with more light and take it again.',
      faceNotFramed:
        'We could not see your face clearly in the frame. Move back a little and take it again.',
      whyFaceMatch:
        'We compare your selfie with the photo on your identity document. This makes sure the application is really yours.',
      cameraLabel: 'Your selfie',
      failed: 'The verification failed. Please take it again, or contact the branch.',
      notMatched:
        'We could not complete the verification. A bank representative will contact you.',
      selfieGuide: 'Look straight at the camera',
      retake: 'Take again',
      uploaded: 'Your photo has been received.',
      uploadFailed: 'The photo could not be sent. Please try again.',
      submitSelfie: 'Send the photo',
      devBypass:
        'No camera? Continue without a photo (for testing). We will still check the photo.',
      whyFaceVerification:
        'We ask this to confirm that you are really you. Your photo is compared with the photo on your identity card, so that nobody else can use your identity.',
      faceVerificationDescription:
        'Take a photo of yourself, looking at the camera. Make sure your face is inside the frame.',
      uploadInstead: 'Upload a photo instead',
      uploadInsteadHint:
        'If your camera is not working, choose a photo of your face from this device.',
      uploadTooLarge: 'That photo is too large. Choose a smaller one.',
      uploadNotAnImage: 'That file is not a photo. Choose a JPG or PNG image.',
    },
    questionnaire: {
      title: 'Answer a few questions',
      yes: 'Yes',
      no: 'No',
      other: 'Other',
      none: 'There are no questions at the moment. Please continue.',
      required: 'Please answer this question.',
      minLength: 'Please write at least {min} characters.',
      maxLength: 'You can write up to {max} characters.',
      invalid: 'That answer is not acceptable. Please give a different answer.',
      min: 'Please enter at least {min}.',
      max: 'Please do not enter more than {max}.',
    },
    branch: {
      title: 'Choose a branch',
      description: 'Choose the branch nearest to you.',
      select: 'Select a branch',
      fixed: 'Your branch has already been assigned.',
      search: 'Search for a branch',
      required: 'Please choose a branch.',
      noResults: 'No branch was found under that name. Please try another name.',
      noBranches: 'This bank has no branches available yet. Please contact the bank.',
      noBranchAssigned:
        'The bank has not told us which branch to use yet. Please contact the bank.',
      /*
       * THE THREE QUESTIONS.
       *
       * A branch is a PLACE, and a place is a district and a thana. The customer is
       * asked where they are, then which thana, then which branch — so every answer
       * leads to another, and the customer is never shown a branch they have to
       * recognise.
       */
      district: 'District',
      districtRequired: 'Please choose your district.',
      chooseDistrict: 'Choose your district',
      chooseDistrictFirst: 'Choose a district first',
      thana: 'Thana',
      thanaRequired: 'Please choose your thana.',
      chooseThana: 'Choose your thana',
      chooseThanaFirst: 'Choose a district and a thana first.',
      branch: 'Branch',
      /*
       * THE SAVED BRANCH IS GONE.
       *
       * The bank closed it, or moved it, since the customer chose it. Their answer is
       * still what the platform holds until they make a new one — but it cannot be
       * submitted, because the bank no longer takes applications there.
       */
      savedBranchGoneTitle: 'The branch you chose is no longer available',
      savedBranchGoneBody:
        'This bank does not take applications at that branch any more. Please choose another one.',
    },
    submit: {
      title: 'Submit your details',
      description:
        'After you submit, your application will be reviewed. The bank will contact you with the result.',
      /*
        THE THANK-YOU.

        <p><strong>WHY IT SAYS THANK YOU AND NOT "SUBMITTED".</strong> "Your application
        has been submitted" is a statement about the platform's machinery — it tells the
        customer what the system did, which is not what the customer wants to know. "Thank
        you. The bank will contact you." is a statement about what happens NEXT, and what
        happens next is the only thing the customer is waiting for. It also answers the
        question the customer has not yet thought to ask: did this work, and do I have to
        do anything?

        <p><strong>AND WHY IT CARRIES NO STATUS.</strong> It used to read "Thank you. The
        bank will contact you. Its status is PENDING_MAKER." The status is the BANK'S
        internal workflow — which of its own staff currently hold the application — and the
        customer asked to open an account, not to watch the bank's queue. Naming a staff
        role teaches the customer the bank's vocabulary for something that is none of
        their business, and makes the bank's own staffing observable to the people it
        verifies. "The bank will contact you" is the whole of what the customer needs.
      */
      success: 'Thank you. The bank will contact you.',
    },
  },

  errors: {
    DOCUMENT_QUALITY_FAILED: 'The photo quality was not good enough. Please take the photo again.',
    DOCUMENT_NOT_FOUND:
      'No identity document photo was found. Take the photo on a flat, plain surface.',
    FACE_MISMATCH: 'We could not complete the verification. A bank representative will contact you.',
    LIVENESS_FAILED:
      'The liveness check failed. Please try the challenge again, or contact the branch.',
    OTP_INVALID: 'The code is not correct. Enter it again, or request a new code.',
    OTP_EXPIRED: 'The code has expired. Request a new code and start again.',
    OTP_ATTEMPTS_EXCEEDED:
      'Too many incorrect codes were entered. Contact the branch for a new code.',
    /*
      THE ALREADY-COMPLETED CODE IS NOW A RESUME SIGNAL, NOT A FAILURE.

      <p><strong>WHY THE WORDING CHANGED.</strong> The server used to refuse a repeat of
      a completed step, and the customer was shown this message. Now a repeat of a
      completed step is ACCEPTED — the OTP steps are re-verified against the code, and a
      form step's answer is overwritten — so the customer should never be blocked by
      this message. It is still in the catalogue because a server that has not been
      redeployed will still send it, and because the client turns it into a resume
      rather than a failure. The wording says what happened, not that something is
      wrong.
    */
    STEP_ALREADY_COMPLETED:
      'This step is already done. Taking you to the next step that needs your attention.',
    SESSION_EXPIRED: 'Your session has expired. Contact the branch to start again.',
    RATE_LIMITED: 'Too many attempts. Please wait a moment and try again.',
    VALIDATION_FAILED: 'Some details are not correct. Please check the fields below and fill them in again.',
    /*
      THE SESSION-SCOPED CODES.

      These are NESTED and not flat, and that is forced by the shape of the server's
      codes. The codes in this group are dotted — `session.resume_already_submitted` —
      and the catalogue is walked one dotted segment at a time. So the code becomes the
      key `errors.session.resume_already_submitted`, and the tree needs a `session`
      group under `errors` for the walk to reach it. A flat key with a dot in its name
      would never be found.
    */
    session: {
      resume_already_submitted:
        'Your application has already been submitted, so it cannot be opened again. Its status is {status}.',
      resume_not_resumable:
        'This application cannot be opened again. Please start a new one.',
      resume_expired: 'This application has expired. Please start a new one.',
      resume_otp_invalid: 'The code is not correct. Enter it again, or request a new code.',
      resume_otp_locked: 'Too many incorrect codes. Please start a new application to try again.',
      resume_otp_resend_limit:
        'Too many codes have been sent to this number. Please wait an hour and try again.',
      resume_invalid_contact: 'That is not a mobile number we can use. Please check it.',
      /*
        THE SUBMITTED-APPLICATION CODE FOR THE STEP PATH.

        <p>The resume path has its own message, and this is the STEP path's. A customer
        who comes back to a submitted application through the flow — rather than through
        the resume link — is told the same thing: the application exists, it cannot be
        changed, and here is its status.
      */
      step_application_submitted:
        'Your application has already been submitted, so it cannot be changed. Its status is {status}.',
      /*
        THE ONE-KYC-PER-BANK CODE.

        <p>The customer proved they own a number that already has an application at
        THIS bank. They are told the application exists and what state it is in — the
        status is the bank's own vocabulary, and the customer asked what happens to
        their application. Another bank is not mentioned: it is not this screen's
        business, and naming another bank's application would leak another tenant's
        relationship with this customer.
      */
      kyc_already_completed:
        'A KYC has already been completed for this mobile number in this bank, so a new one cannot be started. Its status is {status}.',
      /*
        THE OTP CODES, AND WHY THEY ARE HERE.

        <p><strong>THE "SEND CODE" BUTTON CAN RAISE THESE.</strong> Sending a code is a
        request to the server to DELIVER one, so it fails for reasons that verifying a
        code cannot — the number may not be one the platform can use, or too many codes
        may already have been sent to it. These are the messages for those failures, and
        each one names the customer's action: check the number, or wait.
      */
      otp_invalid_contact:
        'That is not a mobile number we can use. Please check it.',
      otp_resend_limit:
        'Too many codes have been sent to this number. Please wait and try again.',
      otp_locked:
        'Too many incorrect codes. Please wait before asking for another one.',
      otp_invalid: 'The code is not correct. Enter it again, or request a new code.',
      otp_expired: 'The code has expired. Request a new code and start again.',
      otp_code_required: 'The code is not correct. Enter it again, or request a new code.',
    },
  },
};
