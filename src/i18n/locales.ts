/**
 * The Bangla and English message catalogues.
 *
 * <p><strong>Bangla is the primary locale.</strong> The customers this app serves are in
 * Bangladesh, and the majority of them will read Bangla. English is the secondary locale,
 * present because the bank's own staff and the reviewers use it, and because a customer who
 * prefers English should not be forced into Bangla.
 *
 * <p><strong>Every user-facing string goes through {@code t()}.</strong> No component
 * hard-codes copy. That is not a style preference: it is what makes the i18n check script
 * (task 6.9) able to prove that no customer-facing string exists in one language only.
 *
 * <p><strong>The shape is flat and nested one level.</strong> A flat map of dotted keys would
 * make the missing-key check trivial, but it makes the translator's view unreadable. One level
 * of nesting — {@code auth.login.title} — keeps the catalogues readable while still grouping
 * related strings.
 */

/**
 * A message catalogue.
 *
 * <p><strong>The tree is genuinely recursive, and the depth is not uniform.</strong> Most
 * namespaces are one level deep ({@code app.title}), but the auth and flow namespaces nest
 * further ({@code auth.login.title}, {@code flow.otp.description}). A two-level type would
 * force those to be flattened into {@code auth.loginTitle}, which reads worse in the
 * catalogue and makes the grouping harder to see.
 *
 * <p>Keys are addressed as dotted paths — {@code auth.login.title} — and {@code translate}
 * resolves them by walking the tree one segment at a time.
 */
export type MessageTree = {
  [key: string]: string | MessageTree;
};

/** The locale codes this app ships. */
export type Locale = 'bn' | 'en';

/** The locale the app starts in. Bangla, always. */
export const DEFAULT_LOCALE: Locale = 'bn';

/** Every locale this app ships, in the order the switcher shows them. */
export const LOCALES: readonly Locale[] = ['bn', 'en'] as const;

/**
 * The human-readable name of each locale, written in that locale.
 *
 * <p>A language switcher that says "English" to an English speaker and "ইংরেজি" to a Bangla
 * speaker is the standard pattern, and it is the one customers expect — a Bangla speaker
 * looking for the English option looks for the Bangla word.
 */
export const LOCALE_NAMES: Record<Locale, string> = {
  bn: 'বাংলা',
  en: 'English',
};

/**
 * The Bangla messages.
 *
 * <p><strong>On the Bangla copy.</strong> These are written to be read by a customer, not by
 * a developer. Where the exact wording matters for a banking customer, it should be checked
 * by a native speaker before the pilot — MASTER.md task 6.9 says so explicitly, and that
 * check has not happened yet. What matters structurally is that the keys are right, the two
 * catalogues agree, and no string is missing.
 *
 * <p><strong>On placeholders.</strong> A placeholder is written {@code {name}} and the
 * i18n check script fails on a string whose placeholders do not match between the two
 * locales. A Bangla string that silently drops an English placeholder would render a
 * customer-facing message with a literal {@code {name}} in it.
 */
export const bn: MessageTree = {
  app: {
    title: 'ই-কেইসি যাচাইকরণ',
    tagline: 'নিরাপদে, সহজে, আপনার ভাষায়',
    loading: 'অপেক্ষা করুন...',
    retry: 'আবার চেষ্টা করুন',
    cancel: 'বাতিল',
    next: 'পরবর্তী',
    back: 'পূর্ববর্তী',
    submit: 'জমা দিন',
    close: 'বন্ধ করুন',
    skipToContent: 'মূল অংশে যান',
    footerNote: 'আপনার তথ্য সুরক্ষিত রাখা হয়।',
  },

  common: {
    error: 'কিছু একটা সমস্যা হয়েছে। আবার চেষ্টা করুন।',
    networkError: 'ইন্টারনেট সংযোগে সমস্যা হয়েছে। আপনার সংযোগ পরীক্ষা করে আবার চেষ্টা করুন।',
    timeout: 'অনুরোধটি সময়মতো শেষ হয়নি। আবার চেষ্টা করুন।',
    tooManyRequests: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    sessionExpired: 'আপনার সেশনের মেয়াদ শেষ হয়েছে।',
    unknownError: 'অজানা একটা সমস্যা হয়েছে।',
    phone: 'মোবাইল নম্বর',
    phoneLastDigits: 'শেষ ৪ সংখ্যা',
    email: 'ইমেইল ঠিকানা',
    reference: 'কাস্টমার রেফারেন্স',
    step: 'ধাপ',
    of: 'এর',
  },

  auth: {
    login: {
      title: 'লগ ইন করুন',
      staffOnly: 'এই পৃষ্ঠাটি শুধুমাত্র কর্মকর্তাদের জন্য।',
      username: 'ব্যবহারকারীর নাম',
      password: 'পাসওয়ার্ড',
      submit: 'লগ ইন',
      failed: 'ব্যবহারকারীর নাম বা পাসওয়ার্ড সঠিক নয়।',
      usernameRequired: 'ব্যবহারকারীর নাম লিখুন।',
      passwordRequired: 'পাসওয়ার্ড লিখুন।',
    },
    passwordSet: {
      title: 'পাসওয়ার্ড নির্ধারণ করুন',
      description: 'আপনার আমন্ত্রণ ইমেইলে দেওয়া পাসওয়ার্ড দিয়ে নতুন পাসওয়ার্ড সেট করুন।',
      invitationCode: 'আমন্ত্রণ কোড',
      newPassword: 'নতুন পাসওয়ার্ড',
      confirmPassword: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
      submit: 'পাসওয়ার্ড সেট করুন',
      mismatch: 'দুটি পাসওয়ার্ড মেলেনি।',
      invalidInvitation: 'আমন্ত্রণ কোডটি সঠিক নয় বা মেয়াদ শেষ।',
      invitationCodeRequired: 'আমন্ত্রণ কোড লিখুন।',
      newPasswordRequired: 'নতুন পাসওয়ার্ড লিখুন।',
      confirmPasswordRequired: 'পাসওয়ার্ড নিশ্চিত করুন।',
    },
    passwordChange: {
      title: 'পাসওয়ার্ড পরিবর্তন করুন',
      description: 'আপনার প্রথম প্রবেশের পর পাসওয়ার্ড পরিবর্তন করা আবশ্যক।',
      currentPassword: 'বর্তমান পাসওয়ার্ড',
      newPassword: 'নতুন পাসওয়ার্ড',
      confirmPassword: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
      submit: 'পাসওয়ার্ড পরিবর্তন করুন',
      mismatch: 'দুটি পাসওয়ার্ড মেলেনি।',
      wrongCurrent: 'বর্তমান পাসওয়ার্ড সঠিক নয়।',
      currentPasswordRequired: 'বর্তমান পাসওয়ার্ড লিখুন।',
      newPasswordRequired: 'নতুন পাসওয়ার্ড লিখুন।',
      confirmPasswordRequired: 'পাসওয়ার্ড নিশ্চিত করুন।',
    },
    passwordStrength: {
      label: 'পাসওয়ার্ডের শক্তি',
      hint: 'কমপক্ষে ১২ অক্ষর এবং তিন ধরনের অক্ষর লাগবে।',
    },
  },

  review: {
    title: 'পর্যালোচনা',
  },

  admin: {
    title: 'টেন্যান্ট প্রশাসন',
    placeholder: 'এই কনসোলটি পরবর্তী পর্বে যুক্ত হবে।',
  },

  flow: {
    title: 'যাচাইকরণ প্রক্রিয়া',
    welcome: 'আপনার পরিচয় যাচাই করতে শুরু করুন',
    resume: 'আপনার প্রক্রিয়া চালিয়ে যান',
    resumeSent: 'আপনার মোবাইল নম্বরে একটি লিংক পাঠানো হয়েছে।',
    stepUnknown: 'এই ধাপটি এখনো উপলব্ধ নয়।',
    steps: {
      PHONE_OTP: 'মোবাইল নম্বর যাচাই',
      ID_VERIFICATION: 'পরিচয়পত্র যাচাই',
      LIVENESS: 'জীবিত সত্যায়ন',
      FACE_MATCH: 'মুখের মিল',
      QUESTIONNAIRE: 'প্রশ্নাবলি',
      PROOF_OF_ADDRESS: 'ঠিকানার প্রমাণ',
      E_SIGNATURE: 'স্বাক্ষর',
      EMAIL_OTP: 'ইমেইল যাচাই',
      BRANCH_DETAILS: 'শাখা নির্বাচন',
    },
    otp: {
      title: 'মোবাইল নম্বরে যাচাইকরণ কোড পাঠানো হয়েছে',
      phoneDescription: 'আমরা {phone} নম্বরে একটি {length} সংখ্যার কোড পাঠিয়েছি।',
      emailDescription: 'আমরা {email} ঠিকানায় একটি {length} সংখ্যার কোড পাঠিয়েছি।',
      code: 'যাচাইকরণ কোড',
      send: 'কোড পাঠান',
      resend: 'পুনরায় পাঠান',
      resendIn: '{seconds} সেকেন্ড পর আবার পাঠানো যাবে',
      verify: 'যাচাই করুন',
      invalidCode: 'কোডটি সঠিক নয়।',
      expired: 'কোডের মেয়াদ শেষ হয়েছে। নতুন কোড চাইুন।',
    },
    camera: {
      starting: 'ক্যামেরা চালু হচ্ছে...',
      unavailable: 'ক্যামেরা ব্যবহার করা যায়নি। অনুমতি দিন এবং আবার চেষ্টা করুন।',
    },
    document: {
      uploadTitle: 'পরিচয়পত্রের ছবি তুলুন',
      uploadDescription: 'আপনার পরিচয়পত্রের সামনের দিকের ছবি তুলুন।',
      takePhoto: 'ছবি তুলুন',
      cameraLabel: 'ক্যামেরার ছবি',
      frameGuide: 'পরিচয়পত্রটি ফ্রেমের মধ্যে রাখুন',
      retake: 'আবার তুলুন',
      usePhoto: 'এই ছবি ব্যবহার করুন',
      qualityFailed: 'ছবিটির মান ঠিক মতো হয়নি। আরেকবার তুলুন।',
      blurry: 'ছবিটি ঝাপসা। ফোনটি স্থির রাখুন।',
      glare: 'ছবিতে আলোর প্রতিফলন আছে।',
      tooDark: 'ছবিটি খুব অন্ধকার। আরো আলোর জায়গায় তুলুন।',
      tooBright: 'ছবিটি খুব উজ্জ্বল। সরাসরি রোদ এড়িয়ে তুলুন।',
      lowContrast: 'ছবিতে পরিষ্কার লেখা দেখা যাচ্ছে না।',
      documentCutOff: 'পরিচয়পত্রের একটি প্রান্ত ছবির বাইরে। ফোনটি একটু দূরে রাখুন।',
      documentNotDetected: 'পরিচয়পত্রটি খুঁজে পাওয়া যায়নি। সমতল জায়গায় ছবি তুলুন।',
      reviewTitle: 'তথ্য যাচাই করুন',
      correctField: 'সংশোধন করুন',
      correctedNotice: 'আপনার সংশোধনটি নথিভুক্ত করা হয়েছে।',
    },
    face: {
      title: 'মুখের মিল যাচাই',
      description: 'ক্যামেরার দিকে তাকান।',
      livenessPrompt: 'আপনার মুখটি ফ্রেমের মধ্যে রাখুন',
      blinkPrompt: 'একবার চোখ বন্ধ করে খুলুন',
      turnPrompt: 'মাথাটি এক পাশে ঘোরান',
      capturing: 'ছবি নেওয়া হচ্ছে...',
      measuring: 'আপনার চালনা পরীক্ষা করা হচ্ছে...',
      motionDetected: 'আপনার চালনা শনাক্ত হয়েছে',
      submitLiveness: 'জীবিত সত্যায়ন সম্পন্ন করুন',
      whyLiveness:
        'আমরা এটি জানতে চাই যে আপনি সত্যিই আপনি। এটি আপনার পরিচয়পত্রের ছবির সাথে মিলিয়ে দেখা হয়, যাতে কেউ অন্যের পরিচয় ব্যবহার করতে না পারে।',
      takeSelfie: 'সেলফি তুলুন',
      selfieTaken: 'আপনার ছবি নেওয়া হয়েছে।',
      selfieUnclear: 'ছবিটি পরিষ্কার নয়। সুরোজ্জ্বল জায়গায় মুখটি ফ্রেমের মধ্যে রেখে আবার তুলুন।',
      whyFaceMatch:
        'আমরা আপনার সেলফি আপনার পরিচয়পত্রের ছবির সাথে মিলিয়ে দেখি। এটি নিশ্চিত করে যে আবেদনটি আপনারই।',
      cameraLabel: 'আপনার সেলফির প্রিভিউ',
      failed: 'যাচাইকরণ ব্যর্থ হয়েছে। আবার চেষ্টা করুন।',
      notMatched:
        'যাচাইকরণ সম্পূর্ণ করা যায়নি। ব্যাংকের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।',
    },
    questionnaire: {
      title: 'কিছু প্রশ্নের উত্তর দিন',
      yes: 'হ্যাঁ',
      no: 'না',
      other: 'অন্যান্য',
      none: 'এই মুহূর্তে কোনো প্রশ্ন নেই।',
      required: 'এই প্রশ্নের উত্তর দেওয়া আবশ্যক।',
      minLength: 'উত্তরটি আরও ছোট করে লিখুন।',
      maxLength: 'উত্তরটি বেশি লম্বা হয়েছে।',
      invalid: 'উত্তরটি সঠিক নয়।',
      min: 'এর চেয়ে বড় মান দিন।',
      max: 'এর চেয়ে ছোট মান দিন।',
    },
    branch: {
      title: 'শাখা নির্বাচন করুন',
      description: 'আপনার কাছাকাছি শাখা বেছে নিন।',
      select: 'শাখা বেছে নিন',
      fixed: 'আপনার শাখা ইতিমধ্যে নির্ধারিত।',
      search: 'শাখা খুঁজুন',
      required: 'একটি শাখা বেছে নিন।',
      noResults: 'কোনো শাখা পাওয়া যায়নি।',
    },
    submit: {
      title: 'আপনার তথ্য জমা দিন',
      description: 'জমা দেওয়ার পর আপনার আবেদন পর্যালোচনা করা হবে।',
      success: 'আপনার আবেদন জমা হয়েছে।',
    },
  },

  errors: {
    DOCUMENT_QUALITY_FAILED: 'ছবির মান ঠিক মতো হয়নি।',
    DOCUMENT_NOT_FOUND: 'পরিচয়পত্রের ছবি পাওয়া যায়নি।',
    FACE_MISMATCH: 'যাচাইকরণ সম্পূর্ণ করা যায়নি। ব্যাংকের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।',
    LIVENESS_FAILED: 'জীবিত সত্যায়ন ব্যর্থ হয়েছে।',
    OTP_INVALID: 'কোডটি সঠিক নয়।',
    OTP_EXPIRED: 'কোডের মেয়াদ শেষ।',
    OTP_ATTEMPTS_EXCEEDED: 'অনেকবার ভুল কোড দেওয়া হয়েছে।',
    STEP_ALREADY_COMPLETED: 'এই ধাপটি ইতিমধ্যে সম্পন্ন হয়েছে।',
    SESSION_EXPIRED: 'আপনার সেশনের মেয়াদ শেষ হয়েছে।',
    RATE_LIMITED: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ পরে আবার চেষ্টা করুন।',
    VALIDATION_FAILED: 'কিছু তথ্য সঠিক নয়। নিচের ক্ষেত্রগুলো দেখুন।',
  },
};

/**
 * The English messages.
 *
 * <p>Structurally identical to {@link bn}: the same keys, the same placeholders. The i18n
 * check script fails the build if they ever diverge.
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
  },

  common: {
    error: 'Something went wrong. Please try again.',
    networkError: 'There is a problem with the internet connection. Check your connection and try again.',
    timeout: 'The request did not finish in time. Please try again.',
    tooManyRequests: 'Too many attempts. Please try again in a moment.',
    sessionExpired: 'Your session has expired.',
    unknownError: 'An unexpected problem occurred.',
    phone: 'Mobile number',
    phoneLastDigits: 'last 4 digits',
    email: 'Email address',
    reference: 'Customer reference',
    step: 'Step',
    of: 'of',
  },

  auth: {
    login: {
      title: 'Sign in',
      staffOnly: 'This page is for staff only.',
      username: 'Username',
      password: 'Password',
      submit: 'Sign in',
      failed: 'The username or password is incorrect.',
      usernameRequired: 'Enter your username.',
      passwordRequired: 'Enter your password.',
    },
    passwordSet: {
      title: 'Set your password',
      description: 'Set a new password using the one in your invitation email.',
      invitationCode: 'Invitation code',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Set password',
      mismatch: 'The two passwords do not match.',
      invalidInvitation: 'The invitation code is incorrect or has expired.',
      invitationCodeRequired: 'Enter the invitation code.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the new password.',
    },
    passwordChange: {
      title: 'Change your password',
      description: 'You must change your password after your first sign-in.',
      currentPassword: 'Current password',
      newPassword: 'New password',
      confirmPassword: 'Confirm the new password',
      submit: 'Change password',
      mismatch: 'The two passwords do not match.',
      wrongCurrent: 'The current password is incorrect.',
      currentPasswordRequired: 'Enter your current password.',
      newPasswordRequired: 'Enter a new password.',
      confirmPasswordRequired: 'Confirm the new password.',
    },
    passwordStrength: {
      label: 'Password strength',
      hint: 'Use at least 12 characters and three kinds of character.',
    },
  },

  review: {
    title: 'Review',
  },

  admin: {
    title: 'Tenant administration',
    placeholder: 'This console arrives in a later phase.',
  },

  flow: {
    title: 'Verification journey',
    welcome: 'Let us verify your identity',
    resume: 'Continue your verification',
    resumeSent: 'We have sent a link to your mobile number.',
    stepUnknown: 'This step is not available yet.',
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
      resendIn: 'You can resend in {seconds} seconds',
      verify: 'Verify',
      invalidCode: 'The code is not correct.',
      expired: 'The code has expired. Request a new one.',
    },
    camera: {
      starting: 'Starting the camera...',
      unavailable: 'The camera could not be used. Please allow it and try again.',
    },
    document: {
      uploadTitle: 'Take a photo of your identity document',
      uploadDescription: 'Take a photo of the front of your identity document.',
      takePhoto: 'Take the photo',
      cameraLabel: 'Camera preview',
      frameGuide: 'Keep the whole document inside the frame',
      retake: 'Take again',
      usePhoto: 'Use this photo',
      qualityFailed: 'The photo quality is not good enough. Please take it again.',
      blurry: 'The photo is blurry. Hold the phone still.',
      glare: 'There is glare on the photo.',
      tooDark: 'The photo is too dark. Take it somewhere with more light.',
      tooBright: 'The photo is too bright. Take it out of direct sunlight.',
      lowContrast: 'The writing on the photo is not clear enough.',
      documentCutOff: 'One edge of the document is outside the photo. Move the phone back a little.',
      documentNotDetected: 'The document could not be found. Take the photo on a flat, plain surface.',
      reviewTitle: 'Check the details',
      correctField: 'Correct',
      correctedNotice: 'Your correction has been recorded.',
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
      cameraLabel: 'Selfie preview',
      failed: 'The verification failed. Please try again.',
      notMatched:
        'We could not complete the verification. A bank representative will contact you.',
    },
    questionnaire: {
      title: 'Answer a few questions',
      yes: 'Yes',
      no: 'No',
      other: 'Other',
      none: 'There are no questions at the moment.',
      required: 'This question must be answered.',
      minLength: 'Please write a shorter answer.',
      maxLength: 'Your answer is too long.',
      invalid: 'That answer is not valid.',
      min: 'Please enter a larger value.',
      max: 'Please enter a smaller value.',
    },
    branch: {
      title: 'Choose a branch',
      description: 'Choose the branch nearest to you.',
      select: 'Select a branch',
      fixed: 'Your branch has already been assigned.',
      search: 'Search for a branch',
      required: 'Please choose a branch.',
      noResults: 'No branches were found.',
    },
    submit: {
      title: 'Submit your details',
      description: 'After you submit, your application will be reviewed.',
      success: 'Your application has been submitted.',
    },
  },

  errors: {
    DOCUMENT_QUALITY_FAILED: 'The photo quality was not good enough.',
    DOCUMENT_NOT_FOUND: 'No identity document photo was found.',
    FACE_MISMATCH: 'We could not complete the verification. A bank representative will contact you.',
    LIVENESS_FAILED: 'The liveness check failed.',
    OTP_INVALID: 'The code is not correct.',
    OTP_EXPIRED: 'The code has expired.',
    OTP_ATTEMPTS_EXCEEDED: 'Too many incorrect codes were entered.',
    STEP_ALREADY_COMPLETED: 'This step has already been completed.',
    SESSION_EXPIRED: 'Your session has expired.',
    RATE_LIMITED: 'Too many attempts. Please try again in a moment.',
    VALIDATION_FAILED: 'Some details are not correct. See the fields below.',
  },
};
