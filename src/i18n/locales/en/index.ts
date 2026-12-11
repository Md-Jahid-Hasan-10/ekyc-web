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
    tagline: 'Secure, simple, in your language',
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
       * THE LINK TO THE BANK-ADMINISTRATOR SIGN-UP PAGE.
       *
       * <p><strong>WHY IT IS HERE AND NOT ONLY ON THE SIGN-UP PAGE.</strong> An
       * administrator arrives at the sign-in page first — it is where the browser starts
       * them — and if that page offers no way through to the sign-up page, they have to be
       * told a URL by somebody.
       *
       * <p><strong>IT NAMES THE AUDIENCE, BECAUSE THE PAGE IS FOR ONE AUDIENCE.</strong>
       * "New bank admin" is what tells a bank administrator that this link is for them.
       * A maker or a checker arrives with a code and belongs on the invitation page, and
       * that page links onward to this one.
       *
       * <p><strong>AND IT IS A LINK, NOT A SECOND SUBMIT BUTTON.</strong> A person on this
       * page is trying to SIGN IN. Offering "create my account" as a button of equal
       * weight would offer them the wrong action for the state they are in. It reads as
       * the secondary path, which is what it is.
       */
      signUpLink: 'New bank admin? Set your password',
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
      /*
       * AND THE WAY TO THE BANK-ADMINISTRATOR PAGE.
       *
       * <p>A bank administrator has NO code at all — the platform registered their
       * address when the bank was created. So a bank administrator who guessed wrong and
       * landed here would be stuck forever, and the page has to point at the door that
       * serves them.
       */
      tenantAdminLink: 'New bank admin? Set your password here',
    },
    tenantSignUp: {
      title: 'Set up your bank administrator account',
      description:
        'Enter the email address your bank registered for you and choose a password of your own.',
      email: 'Email address',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Create my account',
      mismatch: 'The two passwords do not match. Type the same password twice.',
      /*
       * THE GENERIC REFUSAL.
       *
       * <p><strong>ONE MESSAGE FOR EVERY REFUSAL, AND THAT IS DELIBERATE.</strong> The
       * server answers an address that is not a pending administrator, and one that is
       * pending at two banks, with the same generic error a wrong password produces. This
       * page shows the same message for all three — and it could not do better anyway,
       * because the server does not say which case it was.
       *
       * <p>A page that said "that address is not a bank administrator" would be telling
       * the user something the server deliberately withheld: which addresses administer
       * which banks. That is a list, and it is worth building.
       */
      refused:
        'That email address is not registered for a bank administrator, or it is registered at more than one bank. Please check it with your bank.',
      emailRequired: 'Enter your email address.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the password.',
      /*
       * THE TWO WAYS OUT.
       *
       * <p>Back to signing in — for a person who already has a password and landed here
       * by mistake.
       *
       * <p>And to the invitation page — for a maker or a checker who was invited with a
       * code and has no registered address. This page would refuse them, because their
       * address is not a pending administrator, so the other door has to be visible from
       * here.
       */
      signInLink: 'Already have a password? Sign in',
      invitationLink: 'Invited with a code? Set your password here',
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

  review: {
    title: 'Review',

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
      riskGrade: 'Risk grade',
      branch: 'Branch',
      phone: 'Phone',
      email: 'Email',
      submitted: 'Submitted',
      verdict: 'Verdict',
      undecided: 'Not decided yet',
      completedSteps: 'Completed steps',
      noSteps: 'No step completed successfully.',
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
      nothingSelected: 'Choose a case from the list to review it.',
      needsToken: 'Your staff token is required to record a decision.',
      approved: 'Approved. The case is now {status}.',
      rejected: 'Rejected. The case is now {status}.',
      recorded: 'The server recorded the decision against your token’s identity.',
      reasonCodesFromServer: 'The reason codes were loaded from the server.',
      reasonCodesFallback: 'The server could not be reached, so the built-in reason code list is shown. It must match the server’s enum.',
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
      CRITICAL: 'Critical',
    },
  },

  admin: {
    title: 'Administration',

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
      review: 'Review queue',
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
      identifier: 'Identifier',
      empty: 'No banks have been onboarded yet.',
      loadFailed: 'The list of banks could not be loaded.',
      createFailed: 'The bank could not be onboarded.',
      inviteShown: 'Invitation issued',
      inviteShownBody:
        'Give this invitation token to the first administrator in person. It is not shown again.',
    },

    staff: {
      heading: 'Staff',
      invite: 'Invite a staff member',
      cancel: 'Cancel',
      email: 'Email address',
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
    },
  },

  flow: {
    title: 'Verification journey',
    welcome: 'Let us verify your identity',
    resume: 'Continue your verification',
    resumeSent: 'We have sent a link to your mobile number. Tap the link to continue.',
    /*
      THE CONTINUATION KEYS.

      "Resume application" is the "come back later" path: the customer gives their phone
      number, gets a code, and picks their journey back up where they left it — with the
      steps they already completed not asked again.
    */
    resumeContinue: {
      continue: 'Resume application',
      continueHint:
        'Enter the mobile number you used. We will send a code, and you can pick your application up where you left it.',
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
      PROOF_OF_ADDRESS: 'Proof of address',
      E_SIGNATURE: 'Signature',
      EMAIL_OTP: 'Email verification',
      BRANCH_DETAILS: 'Branch selection',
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
      whyFaceMatch:
        'We compare your selfie with the photo on your identity document. This makes sure the application is really yours.',
      cameraLabel: 'Your selfie',
      failed: 'The verification failed. Please take it again, or contact the branch.',
      notMatched:
        'We could not complete the verification. A bank representative will contact you.',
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
    },
    submit: {
      title: 'Submit your details',
      description:
        'After you submit, your application will be reviewed. The bank will contact you with the result.',
      success: 'Your application has been submitted.',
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
