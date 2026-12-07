import type { MessageTree } from '../types';

/**
 * The Bangla messages.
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
 * <p><strong>THE QUALITY BAR FOR THIS CATALOGUE (MASTER.md task 8.21).</strong>
 *
 * <ul>
 *   <li><strong>Natural, plain Bangla.</strong> A literal English-to-Bangla translation
 *       reads as robotic and undermines trust in a bank. Where the English says "a
 *       {length}-digit code", the Bangla says "{length} সংখ্যার কোড" — a Bangla speaker
 *       does not say "একটি ছয় সংখ্যার কোড".</li>
 *   <li><strong>Bangla numerals where a Bangla reader expects them.</strong> Numbers that
 *       are part of a sentence are written in Bangla digits — {@code ধাপ ২ এর ৫}. Numbers
 *       that are identifiers (a phone number, a customer reference) stay in Latin digits,
 *       because the customer has to read them out or quote them exactly.</li>
 *   <li><strong>Keep technical terms simple, or explain them.</strong> "প্রিভিউ" is
 *       English wearing Bangla clothes. "সেলফি" is the word a Bangla smartphone user
 *       actually says, so that one stays.</li>
 *   <li><strong>Errors must say WHAT TO DO.</strong> "ছবিটির মান ঠিক মতো হয়নি" tells the
 *       customer nothing they can act on. "ছবিটি ঝাপসা। ফোনটি স্থির রাখুন" tells them
 *       exactly what to do.</li>
 * </ul>
 *
 * <p><strong>THIS COPY HAS NOT BEEN REVIEWED BY A NATIVE SPEAKER.</strong> It was written
 * by an engineer. MASTER.md task 8.21 requires a native-speaker review before the pilot,
 * and that review has not happened. It is on the pilot checklist.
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
    sessionExpired: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার শুরু করতে চাইলে শাখায় যোগাযোগ করুন।',
    unknownError: 'অজানা একটা সমস্যা হয়েছে। আবার চেষ্টা করুন, না হলে শাখায় যোগাযোগ করুন।',
    phone: 'মোবাইল নম্বর',
    phoneLastDigits: 'শেষ ৪ সংখ্যা',
    email: 'ইমেইল ঠিকানা',
    reference: 'কাস্টমার রেফারেন্স',
    stepOf: 'ধাপ {current} এর {total}',
  },

  auth: {
    login: {
      title: 'লগ ইন করুন',
      staffOnly: 'এই পৃষ্ঠাটি শুধুমাত্র কর্মকর্তাদের জন্য।',
      username: 'ব্যবহারকারীর নাম',
      password: 'পাসওয়ার্ড',
      submit: 'লগ ইন',
      failed: 'ব্যবহারকারীর নাম বা পাসওয়ার্ড সঠিক নয়। দুটো আবার দেখে নিন।',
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
      mismatch: 'দুটি পাসওয়ার্ড মেলেনি। একই পাসওয়ার্ড দুইবার লিখুন।',
      invalidInvitation: 'আমন্ত্রণ কোডটি সঠিক নয় বা মেয়াদ শেষ। নতুন আমন্ত্রণ ইমেইল চাইুন।',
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
      mismatch: 'দুটি পাসওয়ার্ড মেলেনি। একই পাসওয়ার্ড দুইবার লিখুন।',
      wrongCurrent: 'বর্তমান পাসওয়ার্ড সঠিক নয়। আবার লিখুন।',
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
    resumeSent: 'আপনার মোবাইল নম্বরে একটি লিংক পাঠানো হয়েছে। লিংকে ট্যাপ করে চালিয়ে যান।',
    stepUnknown: 'এই ধাপটি এখনো উপলব্ধ নয়। শাখায় যোগাযোগ করুন।',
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
      phoneDescription: 'আমরা {phone} নম্বরে {length} সংখ্যার কোড পাঠিয়েছি।',
      emailDescription: 'আমরা {email} ঠিকানায় {length} সংখ্যার কোড পাঠিয়েছি।',
      code: 'যাচাইকরণ কোড',
      send: 'কোড পাঠান',
      resend: 'পুনরায় পাঠান',
      resendIn: '{seconds} সেকেন্ড পর আবার পাঠানো যাবে।',
      verify: 'যাচাই করুন',
      invalidCode: 'কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।',
      expired: 'কোডের মেয়াদ শেষ হয়েছে। নতুন কোড চাইয়ে আবার শুরু করুন।',
    },
    camera: {
      starting: 'ক্যামেরা চালু হচ্ছে...',
      unavailable: 'ক্যামেরা ব্যবহার করা যায়নি। ব্রাউজারের সেটিংসে ক্যামেরার অনুমতি দিন, তারপর আবার চেষ্টা করুন।',
    },
    document: {
      uploadTitle: 'পরিচয়পত্রের ছবি তুলুন',
      uploadDescription: 'আপনার পরিচয়পত্রের সামনের দিকের ছবি তুলুন।',
      takePhoto: 'ছবি তুলুন',
      cameraLabel: 'আপনার পরিচয়পত্রের ছবি',
      frameGuide: 'পরিচয়পত্রটি ফ্রেমের মধ্যে রাখুন',
      retake: 'আবার তুলুন',
      usePhoto: 'এই ছবি ব্যবহার করুন',
      qualityFailed: 'ছবিটির মান ঠিক মতো হয়নি। আবার তুলুন।',
      blurry: 'ছবিটি ঝাপসা। ফোনটি স্থির রাখুন আর আবার তুলুন।',
      glare: 'ছবিতে আলোর প্রতিফলন পড়েছে। আলো সরাসরি না পড়ে এমন জায়গায় তুলুন।',
      tooDark: 'ছবিটি খুব অন্ধকার। আরও আলোর জায়গায় তুলুন।',
      tooBright: 'ছবিটি খুব উজ্জ্বল। সরাসরি রোদ এড়িয়ে তুলুন।',
      lowContrast: 'ছবিতে পরিষ্কার লেখা দেখা যাচ্ছে না। পরিষ্কার আলোর মধ্যে তুলুন।',
      documentCutOff: 'পরিচয়পত্রের একটি প্রান্ত ছবির বাইরে। ফোনটি একটু দূরে রেখে তুলুন।',
      documentNotDetected: 'পরিচয়পত্রটি খুঁজে পাওয়া যায়নি। সমতল, পরিষ্কার জায়গায় ছবি তুলুন।',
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
      cameraLabel: 'আপনার সেলফি',
      failed: 'যাচাইকরণ ব্যর্থ হয়েছে। আবার তুলুন, না হলে শাখায় যোগাযোগ করুন।',
      notMatched:
        'যাচাইকরণ সম্পূর্ণ করা যায়নি। ব্যাংকের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।',
    },
    questionnaire: {
      title: 'কিছু প্রশ্নের উত্তর দিন',
      yes: 'হ্যাঁ',
      no: 'না',
      other: 'অন্যান্য',
      none: 'এই মুহূর্তে কোনো প্রশ্ন নেই। জমা দিয়ে এগিয়ে যান।',
      required: 'এই প্রশ্নের উত্তর দিন।',
      minLength: 'কমপক্ষে {min} অক্ষর লিখুন।',
      maxLength: 'সর্বোচ্চ {max} অক্ষর লিখতে পারবেন।',
      invalid: 'উত্তরটি গ্রহণযোগ্য নয়। অন্য উত্তর দিন।',
      min: 'কমপক্ষে {min} লিখুন।',
      max: '{max} এর বেশি লিখবেন না।',
    },
    branch: {
      title: 'শাখা নির্বাচন করুন',
      description: 'আপনার কাছাকাছি শাখা বেছে নিন।',
      select: 'শাখা বেছে নিন',
      fixed: 'আপনার শাখা ইতিমধ্যে নির্ধারিত।',
      search: 'শাখা খুঁজুন',
      required: 'একটি শাখা বেছে নিন।',
      noResults: 'এই নামে কোনো শাখা পাওয়া যায়নি। অন্য নামে খুঁজুন।',
    },
    submit: {
      title: 'আপনার তথ্য জমা দিন',
      description: 'জমা দেওয়ার পর আপনার আবেদন পর্যালোচনা করা হবে। ফল জানাতে ব্যাংক আপনার সাথে যোগাযোগ করবে।',
      success: 'আপনার আবেদন জমা হয়েছে।',
    },
  },

  errors: {
    DOCUMENT_QUALITY_FAILED: 'ছবিটির মান ঠিক মতো হয়নি। ছবিটি আবার তুলুন।',
    DOCUMENT_NOT_FOUND: 'পরিচয়পত্রের ছবি পাওয়া যায়নি। সমতল, পরিষ্কার জায়গায় ছবি তুলুন।',
    FACE_MISMATCH: 'যাচাইকরণ সম্পূর্ণ করা যায়নি। ব্যাংকের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।',
    LIVENESS_FAILED: 'জীবিত সত্যায়ন ব্যর্থ হয়েছে। চ্যালেঞ্জটি আবার করে দেখুন, না হলে শাখায় যোগাযোগ করুন।',
    OTP_INVALID: 'কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।',
    OTP_EXPIRED: 'কোডের মেয়াদ শেষ। নতুন কোড চাইয়ে আবার শুরু করুন।',
    OTP_ATTEMPTS_EXCEEDED: 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড নিতে শাখায় যোগাযোগ করুন।',
    STEP_ALREADY_COMPLETED: 'এই ধাপটি ইতিমধ্যে সম্পন্ন হয়েছে। পরের ধাপে যান।',
    SESSION_EXPIRED: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার শুরু করতে চাইলে শাখায় যোগাযোগ করুন।',
    RATE_LIMITED: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    VALIDATION_FAILED: 'কিছু তথ্য ঠিক নেই। নিচের ক্ষেত্রগুলো দেখে আবার পূরণ করুন।',
  },
};
