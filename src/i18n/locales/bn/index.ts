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
    loading: 'অপেক্ষা করুন...',
    retry: 'আবার চেষ্টা করুন',
    cancel: 'বাতিল',
    next: 'পরবর্তী',
    back: 'পূর্ববর্তী',
    submit: 'জমা দিন',
    close: 'বন্ধ করুন',
    skipToContent: 'মূল অংশে যান',
    footerNote: 'আপনার তথ্য সুরক্ষিত রাখা হয়।',
    signOut: 'সাইন আউট',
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
    /*
     * THE SHOW AND HIDE LABELS.
     *
     * <p><strong>WHY THEY DO NOT SAY "পাসওয়ার্ড".</strong> These name the toggle BUTTON, and
     * the button's label is what a screen reader announces and what the tests match on. A
     * label that also said "পাসওয়ার্ড" would be matched by the searches for the password
     * field itself, and every one of those searches would find two things instead of one.
     * The field's own label already says "পাসওয়ার্ড"; the button only has to say whether
     * the field is being shown or hidden.
     */
    show: 'দেখুন',
    hide: 'লুকান',
  },

  auth: {
    login: {
      title: 'লগ ইন করুন',
      staffOnly: 'এই পৃষ্ঠাটি শুধুমাত্র কর্মকর্তাদের জন্য।',
      /*
       * ফিল্ডটি ইমেইল, ব্যবহারকারীর নাম নয়।
       *
       * এপিআই ব্যাংকটি ঠিকানা থেকেই নির্ধারণ করে, তাই সাইন-ইন ফর্মে ব্যাংকের
       * নাম বা কোড চাওয়ার দরকার নেই।
       */
      email: 'ইমেইল ঠিকানা',
      password: 'পাসওয়ার্ড',
      submit: 'লগ ইন',
      failed: 'ইমেইল ঠিকানা বা পাসওয়ার্ড সঠিক নয়। দুটো আবার দেখে নিন।',
      emailRequired: 'আপনার ইমেইল ঠিকানা লিখুন।',
      passwordRequired: 'পাসওয়ার্ড লিখুন।',
      /*
       * আমন্ত্রণ পাতার লিংক।
       *
       * আমন্ত্রিত ব্যক্তি আগে লগ ইন পাতাতেই আসেন, তাই এই পাতা থেকে আমন্ত্রণ পাতায়
       * যাওয়ার পথ না থাকলে তাকে URL বলে দিতে হয়।
       *
       * লিংকে দর্শকের নাম আছে, কারণ পাতাটি একটি দর্শকের জন্য — "আমন্ত্রিত?" বললেই
       * কোড হাতে থাকা ব্যক্তি বুঝতে পারেন এই লিংক তাঁর জন্য।
       *
       * লিংক, বাটন নয় — এই পাতায় থাকা ব্যক্তি লগ ইন করতে এসেছেন, তাই সাইন-আপটি
       * দ্বিতীয় পথ হিসেবে দেখানোই ঠিক।
       */
      signUpLink: 'আমন্ত্রিত? পাসওয়ার্ড নির্ধারণ করুন',
      /*
       * পাসওয়ার্ড রিসেট পাতার লিংক।
       *
       * লগ ইন করতে না পারা মানুষের দুটি পথ — যাঁর কখনও পাসওয়ার্ড ছিল না, আর যাঁর
       * পাসওয়ার্ড ছিল কিন্তু ভুলে গেছেন। দুটি একই রকমের পরিস্থিতি, আর এই পরিস্থিতিতে
       * থাকা মানুষ জানেন না তাঁদের জন্য কোনটি। তাই দুটি লিংক পাশাপাশি, প্রতিটি নিজেই
       * বলে দেয় কার জন্য সেটি।
       */
      forgotPasswordLink: 'পাসওয়ার্ড ভুলে গেছেন?',
    },
    /*
     * পাসওয়ার্ড রিসেট পাতা।
     *
     * নির্দেশনায় দুই স্তরের কথাই আছে। পাতাটি জিজ্ঞেস করতে পারে না কে চাইছেন — কোনো
     * সেশন নেই, আর কী-ই একমাত্র পরিচয়। তাই দুই নির্দেশনাই দেখানো হয়, যিনি তাঁরটি
     * চিনবেন তিনি নিজের পথে যাবেন: টেন্যান্ট অ্যাডমিন প্ল্যাটফর্মের কাছ থেকে, আর মেকার
     * বা চেকার নিজের ব্যাংকের অ্যাডমিনের কাছ থেকে কী নেয়।
     */
    passwordReset: {
      title: 'পাসওয়ার্ড রিসেট করুন',
      description:
        'আপনার অ্যাডমিন যে রিসেট কী দিয়েছেন সেটি লিখে নিজের পছন্দের পাসওয়ার্ড সেট করুন।',
      whoHasTheKey: 'কী কে দেবে?',
      tenantAdminInstruction:
        'আপনি টেন্যান্ট অ্যাডমিন হলে প্ল্যাটফর্ম অ্যাডমিনের কাছ থেকে রিসেট কী নিন।',
      staffInstruction:
        'আপনি মেকার বা চেকার হলে নিজের ব্যাংকের অ্যাডমিনের কাছ থেকে রিসেট কী নিন।',
      key: 'রিসেট কী',
      keyRequired: 'রিসেট কী লিখুন।',
      newPassword: 'নতুন পাসওয়ার্ড',
      confirmPassword: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
      submit: 'পাসওয়ার্ড রিসেট করুন',
      newPasswordRequired: 'নতুন পাসওয়ার্ড লিখুন।',
      confirmPasswordRequired: 'পাসওয়ার্ড নিশ্চিত করুন।',
      invalidKey:
        'রিসেট কীটি সঠিক নয়, মেয়াদ শেষ, অথবা আগেই ব্যবহার হয়ে গেছে। অ্যাডমিনের কাছ থেকে নতুন কী নিন।',
      doneTitle: 'আপনার পাসওয়ার্ড রিসেট হয়েছে',
      doneBody: 'এখন নতুন পাসওয়ার্ড দিয়ে লগ ইন করতে পারেন।',
      signInLink: 'লগ ইন করুন',
    },
    passwordSet: {
      title: 'পাসওয়ার্ড নির্ধারণ করুন',
      description:
        'আপনার ইমেইলে দেওয়া আমন্ত্রণ কোডটি লিখে নিজের পছন্দের পাসওয়ার্ড সেট করুন।',
      invitationCode: 'আমন্ত্রণ কোড',
      newPassword: 'নতুন পাসওয়ার্ড',
      confirmPassword: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
      submit: 'পাসওয়ার্ড সেট করুন',
      mismatch: 'দুটি পাসওয়ার্ড মেলেনি। একই পাসওয়ার্ড দুইবার লিখুন।',
      invalidInvitation: 'আমন্ত্রণ কোডটি সঠিক নয় বা মেয়াদ শেষ। নতুন আমন্ত্রণ ইমেইল চাইুন।',
      invitationCodeRequired: 'আমন্ত্রণ কোড লিখুন।',
      newPasswordRequired: 'নতুন পাসওয়ার্ড লিখুন।',
      confirmPasswordRequired: 'পাসওয়ার্ড নিশ্চিত করুন।',
      /*
       * লগ ইনে ফিরে যাওয়ার পথ।
       *
       * যাঁর পাসওয়ার্ড আগে থেকেই আছে, তিনি ভুল করে এই পাতায় আসতে পারেন — পুরোনো লিংক,
       * বুকমার্ক, কোনো সহকর্মীর আমন্ত্রণ ইমেইল। পথ না থাকলে তিনি আটকে যান।
       */
      signInLink: 'পাসওয়ার্ড আছে? লগ ইন করুন',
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
    title: 'সেটিংস',
    description: 'আপনার অ্যাকাউন্ট, এবং যে পাসওয়ার্ডে আপনি সাইন ইন করেন।',
    account: {
      title: 'আপনার অ্যাকাউন্ট',
      email: 'ইমেইল ঠিকানা',
      role: 'দায়িত্ব',
      /*
       * WHAT IS NOT KNOWN IS NOT INVENTED.
       *
       * <p>A platform administrator works for every bank, so there is no bank name to
       * name, and the role label arrives only once the current-user endpoint has been
       * read. Until then the page says so rather than drawing an empty line that looks
       * broken.
       */
      unknown: 'এখনো পাওয়া যায়নি',
    },
    profileMenu: {
      /*
       * THE MENU BUTTON'S NAME.
       *
       * <p>It says "Account" and not the person's email address, because the email is
       * already drawn inside the button — naming the button with it would read the
       * address twice.
       */
      label: 'অ্যাকাউন্ট',
      settings: 'সেটিংস',
    },
    password: {
      title: 'পাসওয়ার্ড পরিবর্তন করুন',
      description:
        'এমন একটি নতুন পাসওয়ার্ড বেছে নিন যা আপনি অন্য কোথাও ব্যবহার করেন না। অন্য ডিভাইস থেকে আপনি সাইন আউট হয়ে যাবেন।',
      currentPassword: 'বর্তমান পাসওয়ার্ড',
      newPassword: 'নতুন পাসওয়ার্ড',
      confirmPassword: 'নতুন পাসওয়ার্ড নিশ্চিত করুন',
      submit: 'পাসওয়ার্ড সংরক্ষণ করুন',
      /*
       * THE SUCCESS MESSAGE.
       *
       * <p>It says what happened AND what is now true, because the change also signs the
       * person out everywhere else — a fact worth knowing rather than discovering.
       */
      success: 'আপনার পাসওয়ার্ড পরিবর্তন হয়েছে। অন্য সেশন থেকে সাইন আউট করা হয়েছে।',
      wrongCurrent: 'বর্তমান পাসওয়ার্ডটি সঠিক নয়। আবার লিখুন।',
      mismatch: 'দুটি পাসওয়ার্ড মিলছে না। একই পাসওয়ার্ড দুবার লিখুন।',
      policy: 'পাসওয়ার্ডটি প্ল্যাটফর্মের পাসওয়ার্ড নীতির সঙ্গে মেলেনি।',
      currentPasswordRequired: 'আপনার বর্তমান পাসওয়ার্ড লিখুন।',
      newPasswordRequired: 'নতুন পাসওয়ার্ড লিখুন।',
      confirmPasswordRequired: 'পাসওয়ার্ড নিশ্চিত করুন।',
    },
  },

  review: {
    title: 'পর্যালোচনা',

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
      fullName: 'পূর্ণ নাম',
      fatherName: 'পিতার নাম',
      motherName: 'মাতার নাম',
      dateOfBirth: 'জন্ম তারিখ',
      gender: 'লিঙ্গ',
      profession: 'পেশা',
      monthlyIncome: 'মাসিক আয়',
      sourceOfFunds: 'আয়ের উৎস',
      presentAddress: 'বর্তমান ঠিকানা',
      permanentAddress: 'স্থায়ী ঠিকানা',
      sameAsPresent: 'স্থায়ী ঠিকানা বর্তমানের মতো',
      email: 'ইমেইল',
      phone: 'মোবাইল নম্বর',
      accountType: 'অ্যাকাউন্টের ধরন',
      currency: 'মুদ্রা',
      initialDeposit: 'প্রাথমিক জমা',
      maximumInitialDeposit: 'সর্বোচ্চ প্রাথমিক জমা',
      modeOfOperation: 'পরিচালনার ধরন',
      statementPreference: 'বিবরণীর পছন্দ',
      smsAlert: 'এসএমএস সতর্কতা',
      relationship: 'সম্পর্ক',
      nidOrBirthCertificateNo: 'এনআইডি বা জন্ম নিবন্ধন নম্বর',
      address: 'ঠিকানা',
      sharePercentage: 'ব্যালেন্সের শেয়ার',
      guardianName: 'অভিভাবকের নাম',
      guardianRelationship: 'অভিভাবকের সম্পর্ক',
      services: 'সেবাসমূহ',
      termsAccepted: 'শর্তাবলীতে সম্মতি',
      internetBanking: 'ইন্টারনেট ব্যাংকিং',
      mobileBanking: 'মোবাইল ব্যাংকিং',
      debitCard: 'ডেবিট কার্ড',
      smsBanking: 'এসএমএস ব্যাংকিং',
      eStatement: 'ই-স্টেটমেন্ট',
      status: 'অবস্থা',
      checked: 'যাচাই করা হয়েছে',
      bypassed: 'এড়িয়ে যাওয়া হয়েছে',
      capturedSides: 'যে দিকগুলো নেওয়া হয়েছে',
      ocrFields: 'কার্ড থেকে পড়া ঘরগুলো',
      phoneBound: 'সেশনের সাথে যুক্ত নম্বর',
      hash: 'রেফারেন্স',
      masked: 'নম্বর',
      channel: 'চ্যানেল',
    },

    /*
     * THE THREE DROPDOWNS' OWN ANSWERS, IN BANGLA.
     *
     * <p><strong>WHY THE CUSTOMER'S THREE QUESTIONS NEED THEIR OWN ANSWERS HERE.</strong>
     * The bank edits its risk matrix in the console, and the option's LABEL there is the
     * one the reviewer reads — an administrator writing "Salaried (private)" means exactly
     * that. But the customer answers the same question on their phone, in their own
     * language, and "Salaried (private)" in an English string on a Bangla screen is a
     * question a Bangla customer cannot answer confidently.
     *
     * <p><strong>AND THE OPTION'S CODE IS THE KEY, NOT ITS TEXT.</strong> A bank may
     * rename an option, and the platform must not show a stale name for an answer the
     * bank has changed — so the customer's label is looked up by the option's CODE, and
     * the bank's own label is what the customer sees when the code is not one the
     * platform knows. The bank's text is never lost; it is the fallback.
     */
    riskOptions: {
      profession: {
        SALARIED_PRIVATE: 'বেসলিক চাকরিজীবী',
        GOVERNMENT_SERVICE: 'সরকারি চাকরিজীবী',
        BUSINESS_OWNER: 'ব্যবসার মালিক',
        SELF_EMPLOYED_FREELANCER: 'স্বনির্ভরশীল / ফ্রিল্যান্সার',
        PROFESSIONAL: 'পেশাদার (ডাক্তার, প্রকৌশলী, আইনজীবী)',
        STUDENT: 'শিক্ষার্থী',
        HOMEMAKER: 'গৃহকর্মী',
        FARMER: 'কৃষক',
        RETIRED: 'অবসরপ্রাপ্ত',
        POLITICIAN_SPO: 'রাজনীতিবিদ / সরকারি উচ্চপদে',
        UNEMPLOYED: 'বেকার',
        OTHER: 'অন্যান্য',
      },
      monthlyIncome: {
        BELOW_25K: '২৫,০০০ টাকার কম',
        BETWEEN_25K_50K: '২৫,০০০ থেকে ৫০,০০০ টাকা',
        BETWEEN_50K_100K: '৫০,০০১ থেকে ১,০০,০০০ টাকা',
        BETWEEN_100K_200K: '১,০০,০০১ থেকে ২,০০,০০০ টাকা',
        ABOVE_200K: '২,০০,০০০ টাকার বেশি',
      },
      sourceOfFunds: {
        SALARY: 'বেতন',
        BUSINESS_INCOME: 'ব্যবসার আয়',
        REMITTANCE: 'রেমিট্যান্স',
        SAVINGS: 'সঞ্চয়',
        INVESTMENT: 'বিনিয়োগ',
        INHERITANCE_OR_GIFT: 'উত্তরাধিকার বা উৎসাহ',
        AGRICULTURE: 'কৃষি',
        OTHER: 'অন্যান্য',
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
      title: 'আবার সই করুন',
      staffToken: 'আপনার স্টাফ টোকেন',
      hint: 'এই ব্রাউজারে আপনার স্টাফ টোকেন আর নেই — পেজ রিফ্রেশ করলে সেটি মুছে যায়, কারণ ভাগ করা কম্পিউটারে রাখা টোকেন ভাগ করা কম্পিউটারের টোকেনই। এখানে টোকেনটি দিলে কাজ চালিয়ে যেতে পারবেন। এটি শুধু মেমরিতে রাখা হয়।',
    },

    queue: {
      title: 'পর্যালোচনার অপেক্ষায় থাকা কেস',
      filters: 'ছাঁকনি',
      filterStatus: 'অবস্থা',
      filterRisk: 'ঝুঁকির মাত্রা',
      filterBranch: 'শাখা',
      filterAgeDays: 'বয়স (দিন)',
      filterFrom: 'জমার শুরু',
      filterTo: 'জমার শেষ',
      anyStatus: 'সব অবস্থা',
      anyRisk: 'সব মাত্রা',
      anyBranch: 'সব শাখা',
      anyAge: 'সব বয়স',
      clearFilters: 'ছাঁকনি মুছুন',
      loading: 'কেস লোড হচ্ছে…',
      loadFailed: 'কেস লোড করা যায়নি।',
      empty: 'পর্যালোচনার অপেক্ষায় কোনো কেস নেই।',
      emptyFiltered: 'এই ছাঁকনির সঙ্গে মেলে এমন কোনো কেস নেই। পুরো তালিকা দেখতে ছাঁকনি মুছুন।',
      columnCustomer: 'গ্রাহক',
      columnStatus: 'অবস্থা',
      columnRisk: 'ঝুঁকি',
      columnBranch: 'শাখা',
      columnSubmitted: 'জমার সময়',
      columnAge: 'বয়স',
      pagination: 'পৃষ্ঠা',
      previousPage: 'আগের পৃষ্ঠা',
      nextPage: 'পরের পৃষ্ঠা',
      pageNumber: 'পৃষ্ঠা {page}',
    },

    detail: {
      title: 'কেস',
      customer: 'গ্রাহকের তথ্য',
      customerReference: 'গ্রাহকের পরিচিতি',
      status: 'অবস্থা',
      branch: 'শাখা',
      branchDistrict: 'জেলা',
      branchThana: 'থানা',
      phone: 'ফোন',
      email: 'ইমেইল',
      submitted: 'জমার সময়',
      verdict: 'চূড়ান্ত সিদ্ধান্ত',
      undecided: 'এখনো সিদ্ধান্ত হয়নি',
      completedSteps: 'সম্পন্ন ধাপ',
      noSteps: 'কোনো ধাপ সফল হয়নি।',
      /*
        THE QUESTIONNAIRE AND THE NID RESULT.

        <p><strong>WHY THESE ARE ON THE REVIEWER'S SCREEN AND WHY THEY ARE NOT HIDDEN.</strong>
        A maker cannot decide a case about the purpose of the account without seeing the
        answer, and cannot weigh an identity card without seeing what came back from the
        card step. They are the customer's own facts and the platform's observation of the
        card — not the platform's internal tuning and not a reviewer's opinion.
      */
      questionnaire: 'প্রশ্নাবলির উত্তর',
      /*
        THE "NO ANSWERS" LINE IS GONE.

        The platform has RETIRED the questionnaire — it no longer asks it, so a new
        application has no questionnaire answers at all. A reviewer shown "no answers
        were recorded" would conclude something was missing, when in fact nothing was
        asked. The whole section is hidden when there are no answers.
      */
      questionnaireAnswer: 'উত্তর',
      nidResult: 'জাতীয় পরিচয়পত্র',
      /*
        THE IDENTITY CARD'S STATUS.

        <p><strong>WHY THE STATUS IS ITS OWN FACT AND NOT INFERRED.</strong> A reviewer
        looking at a case with a bypassed card check needs to know the identity check was
        BYPASSED — that is a materially different case from one where the card was read
        and came back clean. A payload with no fields looks the same either way, so the
        status is carried explicitly.
      */
      nidStatus: 'পরিচয়পত্র যাচাই',
      nidStatusVerified: 'যাচাইকৃত',
      nidStatusBypassed: 'বাদ দেওয়া হয়েছে',
      nidStatusUnknown: 'যাচাই করা হয়নি',
      /*
        ছবিগুলো।

        <p>পরিচয়পত্রের দুই পাশ এবং সেলফি। বাটনটি হলো ছবির নাম, আর ছবিটি দেখাূ বিচারক
        চাইলেই দেখা যায় — অ্যাপ্লিকেশনের তালিকায় প্রতি সারিতে তিনটি ছবি নামাতে হবে না।
      */
      photographs: 'ছবি',
      nidFront: 'পরিচয়পত্রের সামনের দিক',
      nidBack: 'পরিচয়পত্রের পিছনের দিক',
      selfie: 'সেলফি',
      imageFailed: 'ছবিটি দেখা যায়নি।',
      /*
        সেলফির অবস্থা।

        <p>পরিচয়পত্রের মতোই নিয়ম: ফলাফল না থাকলে তা "যাচাই করা হয়নি", "বাদ দেওয়া
        হয়েছে" নয় — সেলফির ধাপটি হয়তো কখনো চলেনিই।
      */
      faceResult: 'মুখ যাচাই',
      faceStatus: 'মুখের যাচাই',
      faceStatusMatched: 'মিলেছে',
      faceStatusNotMatched: 'মেলেনি',
      faceStatusBypassed: 'বাদ দেওয়া হয়েছে',
      faceStatusUnknown: 'যাচাই করা হয়নি',
      /*
        THE ACCOUNT-OPENING FACTS.

        <p>Each one is its own block because each one is a different shape and each one
        may be absent — a tenant that asks for nominations and one that does not produce
        different records, and a reviewer has to be able to tell "not asked" from
        "the data is missing".
      */
      customerInformation: 'গ্রাহকের তথ্য',
      accountType: 'অ্যাকাউন্টের ধরন',
      accountInformation: 'অ্যাকাউন্টের তথ্য',
      nomineeInformation: 'নমিনি',
      noNomineeInformation: 'কোনো নমিনি রেকর্ড করা হয়নি।',
      nominee: 'নমিনি',
      serviceEnrollment: 'সেবা',
      noServiceEnrollment: 'কোনো সেবা নির্বাচন রেকর্ড করা হয়নি।',
      chosen: 'নির্বাচিত',
      failedAt: '{step} ধাপে প্রক্রিয়া ব্যর্থ হয়েছিল।',
      reviewers: 'পর্যালোচক',
      noReviewers: 'এই কেসটি কেউ এখনো পর্যালোচনা করেননি।',
      role: 'ভূমিকা',
      action: 'কাজ',
      reviewer: 'পর্যালোচক',
      reasonCode: 'কারণ কোড',
      decidedAt: 'সিদ্ধান্তের সময়',
      trail: 'সিদ্ধান্তের ইতিহাস',
      emptyTrail: 'সিদ্ধান্তের ইতিহাস খালি।',
      decision: 'সিদ্ধান্ত',
      noReasonCode: 'কারণ কোড নেই',
      comment: 'কেস ফাইলের জন্য মন্তব্য',
      commentHint: 'এই মন্তব্য কেস ফাইলেই থাকে। গ্রাহককে কারণ কোড জানানো হয়, এই লেখা নয়।',
      approve: 'অনুমোদন',
      reject: 'প্রত্যাখ্যান',
      confirmReject: '{code} কারণ কোড দিয়ে এই কেসটি প্রত্যাখ্যান করবেন? গ্রাহককে জানানো হবে, এবং কেসটি আর খোলা যাবে না।',
      shortcutHint: 'শর্টকাট: অনুমোদনের জন্য {approve}, প্রত্যাখ্যানের জন্য {reject}।',
      needsToken: 'সিদ্ধান্ত লিখতে আপনার স্টাফ টোকেন লাগবে।',
      approved: 'অনুমোদন করা হয়েছে। কেসটি এখন {status}।',
      rejected: 'প্রত্যাখ্যান করা হয়েছে। কেসটি এখন {status}।',
      recorded: 'সার্ভার আপনার টোকেনের পরিচয়ের সঙ্গে সিদ্ধান্তটি রেকর্ড করেছে।',
      reasonCodesFromServer: 'কারণ কোডগুলো সার্ভার থেকে নেওয়া হয়েছে।',
      reasonCodesFallback: 'সার্ভারে পৌঁছানো যায়নি, তাই অন্তর্নির্মিত কারণ কোডের তালিকা দেখানো হচ্ছে। এটি সার্ভারের তালিকার সঙ্গে হুবহু মিলতে হবে।',
      /*
       * প্রশাসকের ক্ষেত্রে সিদ্ধান্তের বোতামের বদলে যে বাক্য থাকে।
       *
       * <p>সার্ভার প্রশাসকের সিদ্ধান্তে 403 দেয়। পাতাটিও সার্ভারের সঙ্গে একমত হয়ে বোতাম
       * দেখায় না — আর এই বাক্যটি কেন তা বলে, যাতে কেস পড়ছেন এমন প্রশাসক মনে না করেন
       * তাঁকে সিদ্ধান্ত দিতে হবে।
       */
      readOnlyNote:
        'আপনি এই কেসটি পড়ছেন। প্রশাসক এটি অনুমোদন বা প্রত্যাখ্যান করতে পারেন না — সেটি পর্যালোককারীর সিদ্ধান্ত, আর সার্ভার তা প্রত্যাখ্যান করে।',
    },

    status: {
      PENDING_MAKER: 'নির্মাতার অপেক্ষায়',
      PENDING_CHECKER: 'যাচাইকারীর অপেক্ষায়',
      ACCEPTED: 'গ্রহণ করা হয়েছে',
      REJECTED: 'প্রত্যাখ্যান করা হয়েছে',
      IN_PROGRESS: 'চলমান',
      FAILED: 'ব্যর্থ',
      ABANDONED: 'পরিত্যাগ করা হয়েছে',
    },

    risk: {
      LOW: 'কম',
      MEDIUM: 'মাঝারি',
      HIGH: 'বেশি',

      /*
        THE RISK SECTION.

        <p><strong>THREE GRADES, NOT FOUR.</strong> The contract's RiskGrade is LOW,
        MEDIUM and HIGH, and the database refuses any other value. There is no
        CRITICAL — offering one in a filter would put a reviewer in front of a list
        that can never be filled, and they would read the empty result as "there are
        no critical cases".
      */
      sectionTitle: 'ঝুঁকি',
      loading: 'ঝুঁকির স্কোর লোড হচ্ছে…',
      loadFailed: 'ঝুঁকির স্কোর লোড করা যায়নি।',
      unavailable: 'ঝুঁকির স্কোর পাওয়া যায়নি।',
      notScored: 'এই আবেদনের জন্য এখনো ঝুঁকির স্কোর হিসাব করা হয়নি।',
      totalScore: 'মোট স্কোর',
      level: 'ঝুঁকির মাত্রা',
      sourceLabel: 'স্কোরের উৎস',
      breakdownTitle: 'স্কোর কীভাবে হিসাব হলো',
      columnFactor: 'বিষয়',
      columnValue: 'গ্রাহকের উত্তর',
      columnPoints: 'পয়েন্ট',
      columnWeight: 'ওজন',
      columnSubtotal: 'উপমোট',
      notCollected: 'সংগ্রহ করা হয়নি',
      matrixVersion: 'ঝুঁকি ম্যাট্রিক্স সংস্করণ {version} অনুযায়ী হিসাব করা হয়েছে।',
      adjusted: 'পর্যালোককারী কর্তৃক সমন্বয় করা হয়েছে।',
      adjustedFrom:
        'প্ল্যাটফর্ম {originalGrade} ({originalScore}) স্কোর দিয়েছিল; পর্যালোককারী {adjustedGrade} নির্ধারণ করেছেন।',
      reason: 'কারণ',
      adjustedBy: 'পরিবর্তনকারী',
      source: {
        AUTOMATIC: 'স্বয়ংক্রিয় (জমার সময় হিসাব করা)',
        ADJUSTED: 'পর্যালোককারী কর্তৃক সমন্বয় করা',
        NOT_SCORED: 'হিসাব করা হয়নি',
      },
    },
  },

  admin: {
    title: 'প্রশাসন',

    /*
     * ব্যাংকের নাম — কনসোলের উপরে।
     *
     * <p><strong>এটি নামের জন্য একটি লেবেল, নাম নয়।</strong> ব্যাংকের নাম সার্ভার থেকে আসে —
     * এটি ব্যাংকের নিজের নাম — তাই এখানে কখনও লেখা হয় না।
     */
    bankName: {
      label: 'আপনার ব্যাংক',
      /*
       * মেকার বা চেকারের কোনো শাখা নেই।
       *
       * <p><strong>এটি ব্যাংক ঠিক করতে পারে এমন একটি তথ্য, কোনো ভাঙা পর্দা নয়।</strong> যে
       * মেকারকে এখনও কোনো শাখায় নিয়োগ দেওয়া হয়নি, তিনিও সাইন ইন করেন ও কাজ করেন — তাঁর
       * শুধু এমন কোনো সারি নেই যেখানে কেস পাঠানো যেত। এই লাইনটি তা কথাতেই বলে, যাতে তিনি
       * কনসোল ভাঙা ভেবে না বসে প্রশাসককে বলেন।
       */
      noBranch: 'কোনো শাখা নিয়োগ দেওয়া হয়নি',
      /*
       * হেডারের নিজের অপেক্ষা, এবং নিজের ব্যর্থতা।
       *
       * <p><strong>দুটোই পাতাকে আটকে রাখে না।</strong> ভূমিকা ও শাখা হলো কনসোলের উপরে একটি
       * সুবিধা, যার ছাড়াও কনসোল চলে। পড়া ব্যর্থ হলে এখানে, হেডারে, ছোট একটি "আবার চেষ্টা"
       * দেখায় — কনসোলের প্রতিটি পাতায় বড় একটি ত্রুটি-ব্যানার নয়, আর পাতা থেমে যাওয়াও নয়।
       */
      loadingProfile: 'আপনার তথ্য লোড হচ্ছে…',
      profileFailed: 'আপনার ভূমিকা ও শাখা লোড করা যায়নি।',
    },

    /*
     * দুই স্তর, এক ক্যাটালগ।
     *
     * প্ল্যাটফর্ম স্তর সব ব্যাংক পরিচালনা করে; টেন্যান্ট স্তর একটি ব্যাংক।
     */
    nav: {
      label: 'প্রশাসনের অংশ',
      tenants: 'সব ব্যাংক',
      staff: 'কর্মকর্তা',
      // রিভিউ কিউটি হলো রিভিউয়ারের কাজের পাতা, এবং তাই এর নাম তার কাজকেই বোঝায়।
      // প্রশাসকের নিরীক্ষা পাতাটি আলাদা — "অনুরোধ" — কারণ দুটি লিংককে একই নাম
      // দিলে ব্যবহারকারী তাদের আলাদা করতে পারতেন না।
      review: 'রিভিউ কিউ',
      requests: 'অনুরোধ',
      kycSteps: 'কেওয়াইসি ধাপ',
      riskMatrix: 'রিস্ক ম্যাট্রিক্স',
      branches: 'শাখাসমূহ',
      // ওয়েবহুক নামটি নিজের ধরনে নামকরণ করা, কাজের নয় — যাতে নেভিগেশনে দেখা যায়
      // এটি আসলে কী জিনিস।
      webhook: 'ওয়েবহুক',
      startSession: 'সেশন শুরু করুন',
    },

    /*
     * টেন্যান্ট প্রশাসকের "সেশন শুরু করুন" পাতা।
     *
     * <p><strong>নোটটিই এই পাতার মূল কথা।</strong> প্রশাসক একটি লিভ লিংক একজন
     * গ্রাহককে দিতে চলেছেন — এসএমএসে, বার্তায়, কিংবা কাগজে — এবং বাটনের নিচের
     * বাক্য জানায় লিংকটি কী এবং এটি একজন গ্রাহকের জন্যই।
     */
    startSession: {
      heading: 'গ্রাহকের যাচাইকরণ শুরু করুন',
      intro:
        'একটি লিংক তৈরি করে গ্রাহককে পাঠান। এটি একজন গ্রাহকের জন্য কাজ করে এবং মেয়াদ শেষ হয়ে যায়।',
      reference: 'গ্রাহক রেফারেন্স',
      referencePlaceholder: 'ঐচ্ছিক — খালি রাখলে প্ল্যাটফর্ম নিজে একটি তৈরি করবে',
      referenceNote:
        'আপনার নিজের ফাইল রেফারেন্স। কেসে আপনার ব্যাংক এটিই দেখবে।',
      create: 'লিংক তৈরি করুন',
      createFailed: 'লিংক তৈরি করা যায়নি।',
      sendNote: 'এই লিংকটি গ্রাহককে পাঠান। এটি একজন গ্রাহকের জন্য কাজ করে।',
      linkHeading: 'লিংক তৈরি হয়েছে',
      linkNote: 'এই লিংকটি গ্রাহককে পাঠান। এটি একজন গ্রাহকের জন্য কাজ করে।',
      link: 'লিংক',
      expires: 'মেয়াদ শেষ হবে',
      copy: 'লিংক কপি করুন',
      copied: 'কপি হয়েছে',
      open: 'নতুন ট্যাবে খুলুন',
      /*
       * গ্রাহককে শাখা জিজ্ঞেস করা হবে, অথচ এই ব্যাংকের এমন কোনো শাখা নেই।
       *
       * লিংকটি এখন একজন সত্যিকারের মানুষের হাতে যাচ্ছে, আর তাঁকে থামাবে একমাত্র শাখার
       * ধাপ। তাই বার্তাটি এখানেই, যেখানে লিংক তৈরি হয়।
       */
      noBranchWarning:
        'গ্রাহকের সেশন শুরু করার আগে অন্তত একটি শাখা যোগ করুন। গ্রাহককে জিজ্ঞেস করা হয় তিনি কোন জেলা ও কোন থানায় — আর জেলা ও থানা নেই এমন শাখা দেখানো যায় না।',
    },

    tenants: {
      heading: 'সব ব্যাংক',
      create: 'নতুন ব্যাংক যুক্ত করুন',
      cancel: 'বাতিল',
      name: 'ব্যাংকের নাম',
      environment: 'পরিবেশ',
      status: 'অবস্থা',
      contactEmail: 'যোগাযোগের ইমেইল',
      adminEmail: 'প্রথম প্রশাসকের ইমেইল',
      adminEmailNote:
        'তিনি আমন্ত্রণ পেয়ে নিজের পাসওয়ার্ড নির্ধারণ করবেন। আমন্ত্রণ কোড একবারই দেখা যাবে।',
      /*
       * ডুপ্লিকেট ইমেইল প্রত্যাখ্যান।
       *
       * API যে ইমেইলটি ইতিমধ্যে অন্য কোনো ব্যাংক ব্যবহার করছে তা প্রত্যাখ্যান করে, আর প্রত্যাখ্যানের
       * সময় কোন ব্যাংকের নাম বলে না — তাই এই বাক্যটি কী করতে হবে তা বলে, আর কিছু বলে না।
       */
      adminEmailTaken: 'এই ইমেইলটি ইতিমধ্যে ব্যবহার করা হচ্ছে। অন্য একটি ইমেইল ব্যবহার করুন।',
      identifier: 'পরিচয়',
      empty: 'এখনো কোনো ব্যাংক যুক্ত করা হয়নি।',
      loadFailed: 'ব্যাংকের তালিকা লোড করা যায়নি।',
      createFailed: 'ব্যাংকটি যুক্ত করা যায়নি।',
      inviteShown: 'আমন্ত্রণ পাঠানো হয়েছে',
      inviteShownBody:
        'এই আমন্ত্রণ কোডটি প্রথম প্রশাসককে সরাসরি দিন। এটি আর দেখা যাবে না।',
      /*
       * ব্যাংকের প্রশাসকগণ, ব্যাংকের নিচে।
       *
       * <p>প্ল্যাটফর্ম স্তরের রিসেট-কী দায়িত্ব একটি ব্যাংকের প্রশাসকের প্রতি, আর প্রশাসকদের
       * খোঁজার জায়গা হলো এই ব্যাংকের সারি। তাই ব্যাংকটি প্রসারিত করলে তার প্রশাসকরা দেখা
       * যায়, আর প্রত্যেকের পাশে তার কী তৈরির কাজটি থাকে।
       */
      showAdministrators: 'প্রশাসকদের দেখান',
      hideAdministrators: 'প্রশাসকদের লুকান',
      noAdministrators: 'এই ব্যাংকে এখনো কোনো প্রশাসক নেই।',
      staffLoadFailed: 'এই ব্যাংকের প্রশাসকদের তালিকা লোড করা যায়নি।',
      generateResetKey: 'পাসওয়ার্ড রিসেট কী তৈরি করুন',
      resetKeyFailed: 'পাসওয়ার্ড রিসেট কী তৈরি করা যায়নি।',
      actions: 'কাজ',

      /*
       * ব্যাংকের অবস্থা — সক্রিয় বা নিষ্ক্রিয়।
       *
       * <p><strong>ডেটাবেসে SUSPENDED লেখা আছে; কনসোলে "নিষ্ক্রিয়" দেখানো হয়।</strong> সংরক্ষিত
       * মানটি বদলানো হয়নি, কারণ কলামের CHECK বাধা সবসময় ACTIVE / SUSPENDED বলেছে এবং
       * তা প্রশস্ত করতে ইতিহাস পুনরায় লিখতে হতো। "নিষ্ক্রিয়" যা একজন ব্যাংক প্রশাসক পড়েন,
       * তাই ব্যাজে তা দেখানো হয়, আর কঁটা মান স্ক্রিনে পৌঁছায় না।
       */
      statusActive: 'সক্রিয়',
      statusDeactivated: 'নিষ্ক্রিয়',

      /*
       * দুটি কাজ।
       *
       * <p><strong>লেবেলগুলো অবস্থা নয়, কাজের নাম বলে।</strong> সক্রিয় ব্যাংক "নিষ্ক্রিয় করুন"
       * দেখায়; নিষ্ক্রিয় ব্যাংক "সক্রিয় করুন" দেখায়। অবস্থার নামে লেবেল করলে অবস্থা বদলালে
       * বোতামের অর্থও বদলে যেত।
       */
      deactivate: 'নিষ্ক্রিয় করুন',
      activate: 'সক্রিয় করুন',
      deactivateTitle: 'এই ব্যাংকটি নিষ্ক্রিয় করুন',
      activateTitle: 'এই ব্যাংকটি সক্রিয় করুন',
      confirmBody:
        'এতে ব্যাংকটি যা করতে পারবে তা বদলাবে। ব্যাংকের কিছুই মুছে যাবে না, আর পরিবর্তনটি ফিরিয়ে আনা যাবে।',

      /*
       * পরিণতি, মানুষের ভাষায়।
       *
       * <p><strong>যে বাক্যটি গুরুত্বপূর্ণ তা স্টাফ সম্পর্কিত।</strong> একজন প্রশাসকের প্রশ্ন
       * "সারিতে কী লেখা আছে" নয় — "মানুষদের কী হবে"। তাই ডায়ালগে বলা আছে যে তারা এখনো
       * সাইন ইন করতে পারবে, তাদের সারির কেসগুলো দেখতে পারবে, আর নতুন যাচাই শুরু করতে পারবে না।
       */
      deactivateConsequence:
        "ব্যাংকের স্টাফ এখনো সাইন ইন করতে পারবে, আর তার মেকার ও চেকাররা তাদের সারিতে থাকা কেসগুলো দেখতে ও দেখাবে পারবে। তবে ব্যাংকটি নতুন গ্রাহক যাচাই শুরু করতে পারবে না।",
      activateConsequence:
        'ব্যাংকটি আবার নতুন গ্রাহক যাচাই শুরু করতে পারবে। তার স্টাফ, কেস ও ইতিহাস কখনো মোছা হয়নি, তাই কিছুই নতুন করে তৈরি হচ্ছে না।',

      /*
       * নিশ্চিতকরণের বোতামগুলো।
       *
       * <p><strong>তাদের নাম সারির বোতামের নাম থেকে ইচ্ছাকৃতভাবে আলাদা।</strong> দুটোই
       * "নিষ্ক্রিয় করুন" হলে পাতায় একই অ্যাক্সেসিবল নামের দুটি বোতাম থাকত, আর যে কোনো একটি
       * খুঁজতে গেলে দুটোই পাওয়া যেত।
       */
      confirmDeactivate: 'ব্যাংক নিষ্ক্রিয় করুন',
      confirmActivate: 'ব্যাংক সক্রিয় করুন',

      /*
       * নোটিসগুলো।
       *
       * <p><strong>এগুলো ব্যাংকের নাম বলে।</strong> "ব্যাংকটি নিষ্ক্রিয় করা হয়েছে" বললে বোঝা যায়
       * কিছু একটা হয়েছে, কিন্তু কী হয়েছে তা বোঝা যায় না।
       */
      deactivatedTitle: 'ব্যাংক নিষ্ক্রিয় করা হয়েছে',
      deactivatedBody: '{name} নতুন গ্রাহক যাচাই শুরু করতে পারবে না। কিছুই মোছা হয়নি।',
      activatedTitle: 'ব্যাংক সক্রিয় করা হয়েছে',
      activatedBody: '{name} আবার নতুন গ্রাহক যাচাই শুরু করতে পারবে।',
      statusChangeFailed: 'ব্যাংকের অবস্থা বদলানো যায়নি।',

      /*
       * স্থায়ী মুছে ফেলা — পার্মানেন্ট ডিলিট।
       *
       * <p><strong>এটি তৃতীয় আলাদা কাজ।</strong> সক্রিয় করা, নিষ্ক্রিয় করা আর মুছে ফেলা —
       * তিনটি আলাদা কাজ, তিনটি আলাদা ফলাফল। তাই তিনটি বোতাম আলাদা করে দেওয়া হয়েছে, একটি
       * বোতামের অর্থ বদলে না।
       */
      delete: 'মুছে ফেলুন',
      deleteTitle: 'এই ব্যাংকটি স্থায়ীভাবে মুছে ফেলুন',

      /*
       * অপরিবর্তনীয় কাজের সতর্কতা।
       *
       * <p><strong>এটি স্পষ্ট করে বলা হয়েছে।</strong> "মুছে ফেলুন" শব্দটি মানুষ পড়ে ছাড়াই চাপে
       * দেয়। নিচের বাক্যটিই তাদের জানায় আসলে কী হতে চলেছে, এবং কোন কোন জিনিস অস্তিত্ব থেকে
       * মুছে যাবে তা তুলে ধরে।
       */
      deleteWarning: 'এই কাজটি স্থায়ী এবং অপরিবর্তনীয়।',
      deleteWarningBody:
        'এই টেন্যান্ট ব্যাংকটি মুছে ফেললে সংশ্লিষ্ট সব ব্যবহারকারী, এন্ড ইউজারের তথ্য, ই-কেইওয়াইসি অনুরোধ, সেশন রেকর্ড, কনফিগারেশন এবং অন্যান্য টেন্যান্ট-নির্দিষ্ট তথ্য স্থায়ীভাবে মুছে যাবে।',

      /*
       * নাম লিখে নিশ্চিতকরণ।
       *
       * <p><strong>প্রশাসককে ব্যাংকের নাম লিখতে হবে।</strong> নিশ্চিতকরণের বোতাম পড়া ছাড়াই
       * চাপা হয়; নাম লেখা হয় না। সার্ভারও এটি যাচাই করে — সঠিক নাম ছাড়া সরাসরি API কল
       * প্রত্যাখ্যাত হয় এবং ব্যাংকটি অক্ষত থাকে — তাই এই ইনপুটটি সুবিধা, নিশ্চয়তা নয়।
       */
      deleteConfirmPrompt: 'নিশ্চিত করতে ব্যাংকের নামটি হুবহু লিখুন:',
      deleteConfirmPlaceholder: 'ব্যাংকের নাম',
      deleteConfirmMismatch: 'নামটি মেলেনি। উপরের মতো হুবহু লিখুন।',

      /*
       * নিশ্চিতকরণের বোতাম।
       *
       * <p><strong>এর নাম সারির বোতামের নাম থেকে ইচ্ছাকৃতভাবে আলাদা।</strong> দুটোই "মুছে ফেলুন"
       * হলে পাতায় একই অ্যাক্সেসিবল নামের দুটি বোতাম থাকত, আর যে কোনো একটি খুঁজতে গেলে দুটোই
       * পাওয়া যেত।
       */
      confirmDelete: 'স্থায়ীভাবে মুছে ফেলুন',

      /*
       * নোটিসগুলো।
       *
       * <p><strong>এগুলো ব্যাংকের নাম বলে।</strong> ব্যাংকটি মুছে ফেলার পর তার নামই তার একমাত্র
       * অবশিষ্ট, আর প্রশাসক কাউকে জানাতে যাচ্ছেন।
       */
      deletedTitle: 'ব্যাংক মুছে ফেলা হয়েছে',
      deletedBody: '{name} এবং তার অধীনের সবকিছু স্থায়ীভাবে মুছে ফেলা হয়েছে।',
      deleteFailed: 'ব্যাংকটি মুছে ফেলা যায়নি।',
      deleteIrreversible: 'এটি আর ফেরানো যাবে না।',
    },

    /*
     * রিসেট কী মডাল।
     *
     * <p><strong>কীটি মডালে দেখানো হয়, নোটিসে নয়।</strong> কী-এর শুধু হ্যাশ রাখা হয়, তাই এই
     * মডালই সেই এক মুহূর্ত যখন কীটি পড়ার যোগ্য অবস্থায় থাকে। পাতার উপরের নোটিসটি সরে যেত,
     * আর সরে যাওয়া একটি কী মানে সেটিকে আবার তৈরি করতে হয়।
     */
    resetKey: {
      title: 'পাসওয়ার্ড রিসেট কী',
      keyLabel: 'রিসেট কী',
      forLabel: 'কার জন্য',
      rolesLabel: 'ভূমিকা',
      expiresLabel: 'মেয়াদ শেষ হবে',
      handOver:
        'এই কীটি সংশ্লিষ্ট ব্যক্তিকে সরাসরি দিন। এটি একবারই কাজ করে, আর উপরের সময় পেরিয়ে গেলে আর কাজ করে না।',
      copy: 'কীটি কপি করুন',
      copied: 'কপি হয়েছে',
      close: 'বন্ধ করুন',
    },

    staff: {
      heading: 'কর্মকর্তা',
      invite: 'কর্মকর্তা আমন্ত্রণ করুন',
      cancel: 'বাতিল',
      email: 'ইমেইল ঠিকানা',
      /*
       * ডুপ্লিকেট ইমেইল প্রত্যাখ্যান।
       *
       * API যে ইমেইলটি ইতিমধ্যে অন্য কোনো ব্যাংক ব্যবহার করছে তা প্রত্যাখ্যান করে, আর প্রত্যাখ্যানের
       * সময় কোন ব্যাংকের নাম বলে না — তাই এই বাক্যটি কী করতে হবে তা বলে, আর কিছু বলে না।
       */
      emailTaken: 'এই ইমেইলটি ইতিমধ্যে ব্যবহার করা হচ্ছে। অন্য একটি ইমেইল ব্যবহার করুন।',
      role: 'ভূমিকা',
      roleNote:
        'একজন মেকার কেস প্রস্তুত করেন, আরেকজন চেকার সিদ্ধান্ত নেন। দুজন আলাদা মানুষ হতে হবে।',
      status: 'অবস্থা',
      lastLogin: 'শেষ লগ ইন',
      actions: 'কাজ',
      empty: 'এই তালিকায় এখনো কোনো কর্মকর্তা নেই।',
      loadFailed: 'কর্মকর্তার তালিকা লোড করা যায়নি।',
      inviteFailed: 'আমন্ত্রণ পাঠানো যায়নি।',
      deactivateFailed: 'কর্মকর্তাকে সরানো যায়নি।',
      deactivate: 'সরান',
      inviteShown: 'আমন্ত্রণ পাঠানো হয়েছে',
      inviteShownBody:
        'এই আমন্ত্রণ কোডটি নতুন কর্মকর্তাকে সরাসরি দিন। এটি আর দেখা যাবে না।',
      /*
       * একসাথে একাধিক কর্মকর্তা যোগ করা।
       *
       * একটি ব্যাংক যখন একটি বিভাগ নিয়োগ করে, তখন একসাথে অনেককে আমন্ত্রণ জানাতে হয়। তাই
       * কনসোলে আরেকটি দরজা আছে: প্রতিটি সারিতে একটি ঠিকানা আর একটি ভূমিকা।
       */
      bulkInvite: 'একসাথে একাধিকজন যোগ করুন',
      bulkInviteHeading: 'একসাথে একাধিক কর্মকর্তা যোগ করুন',
      bulkInviteNote:
        'প্রতি সারিতে একটি ঠিকানা ও একটি ভূমিকা লিখুন, তারপর সবগুলো একসাথে পাঠান। প্রত্যেকজনের জন্য আলাদা আমন্ত্রণ কোড তৈরি হবে।',
      bulkAddRow: 'আরেকটি সারি যোগ করুন',
      bulkRemoveRow: 'এই সারিটি সরান',
      bulkRowsEmpty: 'পূরণ করার মতো কোনো সারি নেই। আগে একটি সারি যোগ করুন।',
      bulkSubmit: 'আমন্ত্রণ পাঠান',
      bulkFailed: 'আমন্ত্রণ পাঠানো যায়নি।',
      bulkIssued: 'আমন্ত্রণ পাঠানো হয়েছে',
      bulkIssuedBody:
        'প্রতিটি আমন্ত্রণ কোড সংশ্লিষ্ট ব্যক্তিকে সরাসরি দিন। এগুলো আর দেখা যাবে না।',
      bulkFailures: 'যেগুলো পাঠানো হয়নি',
      /*
       * শেষ প্রশাসককে সরানোর অনীকার।
       *
       * সার্ভার `client.last_tenant_admin` কোড দিয়ে অনীকার করে, আর এই পাতা তার নিজের
       * বাংলা বাক্য দেখায় — সার্ভারের বাক্য ইংরেজিতে।
       */
      lastAdmin:
        'এই ব্যাংকের শেষ প্রশাসক। একজনকে সরানোর আগে অন্য একজন প্রশাসক নিয়োগ করুন।',
      roleAdminNote:
        'একজন ব্যাংক প্রশাসক কর্মকর্তা যোগ ও সরাতে পারেন। শেষ প্রশাসককে সরানোর আগে অন্য একজন নিয়োগ করুন।',
      /*
       * কর্মকর্তা যে শাখায় নিয়োগ হয়।
       *
       * একজন মেকার বা চেকার একটি সারির কাজ করেন, আর শাখা ছাড়া সারি মানে কেউ সেটাতে
       * পৌঁছাতে পারে না। তাই শাখা জিজ্ঞেস করা হয়, আর ব্যাংক যেসব শাখা এখন চালু
       * রেখেছে শুধু সেগুলোই দেখানো হয় — বন্ধ শাখায় নিয়োগ করলে তার সারি সবসময় ফাঁকা
       * থাকবে।
       */
      branch: 'শাখা',
      branchChoose: 'একটি শাখা বেছে নিন',
      branchNote:
        'একজন মেকার বা চেকার একটি শাখায় কাজ করেন। তিনি যে অনুরোধগুলো দেখেন সেগুলো সেই শাখা থেকে এসেছে।',
      /*
       * কাউকে অন্য শাখায় সরানো।
       *
       * এক শাখায় নিয়োগ দেওয়া মেকারকে অন্য শাখায় সরানো যায় — স্থানান্তর, পদোন্নতি, কিংবা
       * যে শাখা থেকে রিভিউয়ার চলে গেছে। সরানোর সুযোগ শুধু তাদের দেওয়া হয় যারা সারির কাজ
       * করেন, কারণ প্রশাসক পুরো ব্যাংকের এবং তাঁকে সরানোর কোনো শাখা নেই।
       */
      changeBranch: 'শাখা পরিবর্তন',
      saveBranch: 'শাখা সংরক্ষণ',
      branchChangeFailed: 'শাখা পরিবর্তন করা যায়নি।',
      branchNoneOpen:
        'এই ব্যাংকের কোনো শাখা চালু নেই। মেকার বা চেকার নিয়োগের আগে একটি শাখা চালু করুন।',
      /*
       * পাসওয়ার্ড রিসেট কী।
       *
       * <p>একজন ব্যাংক প্রশাসক তাঁর মেকার বা চেকারকে অ্যাকাউন্টে ফিরে আসার একটি উপায় দিতে পারেন।
       * কীটি একবারই দেখা যায়, আর প্রশাসক তাকে সংশ্লিষ্ট ব্যক্তিকে সরাসরি দেন।
       */
      generateResetKey: 'পাসওয়ার্ড রিসেট কী তৈরি করুন',
      resetKeyFailed: 'পাসওয়ার্ড রিসেট কী তৈরি করা যায়নি।',
    },

    /*
     * প্রশাসকের শুধু-পর্যবেক্ষণ কনসোল।
     *
     * <p><strong>এই পাতা পড়ে, ঠিক করে না।</strong> প্রশাসক ব্যাংকের সব অনুরোধ দেখতে পান,
     * কিন্তু তার ওপর সিদ্ধান্ত নিতে পারেন না — সার্ভার প্রশাসকের সিদ্ধান্তে 403 দেয়, তাই এই
     * পাতায় কোনো সিদ্ধান্তের বোতাম নেই এবং পাঠক যেখানে দেখবে সেখানেই তা বলা আছে।
     */
    requests: {
      heading: 'অনুরোধ',
      intro:
        'আপনার ব্যাংকের সব অনুরোধ — নির্মাতার অপেক্ষায়, যাচাইকারীর অপেক্ষায়, গ্রহণ করা ও প্রত্যাখ্যাত। এখানে সেগুলো পড়া যায়; সিদ্ধান্ত দেওয়া পর্যালোককারীর কাজ।',
      clearFilters: 'ফিল্টার মুছে ফেলুন',
      filterStatus: 'অবস্থা',
      statusAll: 'সব অবস্থা',
      filterBranch: 'শাখা',
      branchAll: 'সব শাখা',
      filterFrom: 'জমার শুরু',
      filterTo: 'জমার শেষ',
      listHeading: 'অনুরোধগুলো',
      count: 'এই পাতায় {count}টি',
      columnStatus: 'অবস্থা',
      columnBranch: 'শাখা',
      columnCustomer: 'গ্রাহক',
      columnSubmitted: 'জমার সময়',
      columnDecided: 'সিদ্ধান্তের সময়',
      empty: 'এই ফিল্টারের সঙ্গে মেলে এমন কোনো অনুরোধ নেই।',
      loadFailed: 'অনুরোধগুলো লোড করা যায়নি।',
      previous: 'আগেরটি',
      next: 'পরেরটি',
      page: 'পৃষ্ঠা {page}',
      detailTitle: 'অনুরোধটি',
      detailIntro:
        'এই অনুরোধে কে কী করেছে, আর তারপর কী হয়েছে। ইতিহাস সার্ভার থেকে পড়া হয়, সারি থেকে নয়।',
      detailFailed: 'অনুরোধটি লোড করা যায়নি।',
      readOnlyNote:
        'আপনি এই অনুরোধটি পড়ছেন। প্রশাসক অনুরোধ অনুমোদন বা প্রত্যাখ্যান করতে পারেন না — সেটি পর্যালোককারীর সিদ্ধান্ত, আর সার্ভার তা প্রত্যাখ্যান করে।',
    },

    /*
     * কেওয়াইসি ধাপের সেটিং।
     *
     * <p><strong>টেন্যান্ট ঠিক করে কোন ধাপগুলো চলবে; ক্রম কিন্তু নির্দিষ্ট।</strong> তাই এই পাতাটি
     * সুইচের তালিকা, আর কপি সেটাই বলে — কোনো ব্যাংক প্রশাসক “ধাপ বন্ধ করা যায়” পড়ে ভাবলেন
     * তারা সাজানোও পারেন, সেটা প্ল্যাটফর্মের দেওয়া প্রতিশ্রুতি নয়।
     */
    kycSteps: {
      heading: 'কেওয়াইসি ধাপ',
      intro:
        'ঠিক করুন আপনার গ্রাহকদের কোন ধাপগুলোর তথ্য চাওয়া হবে। ধাপগুলোর ক্রম কখনোই বদলায় না।',
      required: 'আবশ্যক',
      requiredNote:
        'মোবাইল নম্বরের মাধ্যমেই আমরা গ্রাহকের সাথে যোগাযোগ করি, আর তাও এটি তিনি নিজের আবেদনে ফিরে আসার মাধ্যম — তাই এই ধাপ সবসময় চালু থাকে।',
      save: 'ধাপগুলো সংরক্ষণ করুন',
      saveNote:
        'নতুন গ্রাহকরা এই ধাপগুলো দেখবেন। ইতিমধ্যে চলমান গ্রাহকরা তাদের বর্তমান ধাপগুলোই রাখবে।',
      saved: 'ধাপগুলো সংরক্ষণ হয়েছে',
      savedBody:
        'নতুন গ্রাহকরা এই ধাপগুলো দেখবেন। ইতিমধ্যে চলমান গ্রাহকরা তাদের বর্তমান ধাপগুলোই রাখবে।',
      loadFailed: 'ধাপগুলো লোড করা যায়নি।',
      saveFailed: 'ধাপগুলো সংরক্ষণ করা যায়নি।',
      /*
       * এই পাতা নিজের ভাষায় ব্যাখ্যা করে এমন দুটি অনীকার।
       *
       * সার্ভার `client.mandatory_kyc_step_missing` ও `client.unknown_kyc_step` কোড দিয়ে
       * অনীকার করে। সার্ভারের বাক্য ইংরেজিতে, আর এই পাতা তেমন নয়।
       */
      mandatoryMissing: 'মোবাইল নম্বর যাচাইয়ের ধাপটি চালু থাকতেই হবে।',
      unknownStep: 'ধাপগুলোর একটি প্ল্যাটফর্মের অফার করা ধাপ নয়।',
      /*
       * শুধু মোবাইল নম্বরের যাত্রা।
       *
       * বাকি সব ধাপ বন্ধ করলে গ্রাহকের কাছ থেকে শুধু মোবাইল নম্বর চাওয়া হয়। এটি ব্যাংকের নিজের
       * সিদ্ধান্ত, তাই পাতাটি তা আটকায় না — তার অর্থই বলে দেয়।
       */
      phoneOnlyTitle: 'শুধু মোবাইল নম্বর যাচাই হবে',
      phoneOnlyBody:
        'বাকি সব ধাপ বন্ধ থাকলে গ্রাহকের কাছ থেকে শুধু মোবাইল নম্বর চাওয়া হবে। আপনি এটি সংরক্ষণ করতে পারেন, তবে আবেদনে আর কোনো তথ্য থাকবে না।',
      /*
       * প্রতিটি ধাপ আসলে গ্রাহকের কাছ থেকে কী চায়।
       */
      descriptions: {
        PHONE_OTP:
          'আমরা গ্রাহকের মোবাইল নম্বরে একটি যাচাইকরণ কোড পাঠাই এবং উত্তরটি পড়ে নিই।',
        BRANCH_DETAILS: 'গ্রাহক তাঁর আবেদন যে শাখায় জমা হবে তা বেছে নেন।',
        NID_VERIFICATION:
          'গ্রাহক তাঁর জাতীয় পরিচয়পত্রের দুই পাশের ছবি তোলেন, এবং আমরা তা থেকে তথ্যগুলো পড়ে নিই।',
        FACE_VERIFICATION:
          'গ্রাহক একটি সেলফি তোলেন, যেটি পরিচয়পত্রের সঙ্গে তুলনা করা হয়।',
        CUSTOMER_INFORMATION:
          'গ্রাহক তাঁর নাম, পিতা-মাতার নাম, জন্মতারিখ ও ঠিকানা জানান।',
        ACCOUNT_TYPE: 'গ্রাহক তিনি কোন ধরনের অ্যাকাউন্ট খুলছেন তা বেছে নেন।',
        ACCOUNT_INFORMATION:
          'গ্রাহক মুদ্রা, প্রাথমিক জমা, পরিচালনার ধরন এবং যে বিবরণী চান তা জানান।',
        NOMINEE_INFORMATION: 'গ্রাহক তাঁর সম্পদের উত্তরাধিকারী হিসেবে যাদের নাম করেন।',
        SERVICE_ENROLLMENT:
          'গ্রাহক অ্যাকাউন্টে কোন সেবাগুলো চান তা বেছে নেন এবং শর্তাবলীতে সম্মতি দেন।',
      },
    },

    /*
     * টেন্যান্ট প্রশাসকের শাখাসমূহ।
     *
     * <p><strong>পৃষ্ঠাটি নিয়মগুলো প্রশাসকের নিজের ভাষায় ব্যাখ্যা করে।</strong> সার্ভারের
     * বাক্য ইংরেজিতে, কিন্তু এই পৃষ্ঠা ইংরেজি নয় — তাই গুরুত্বপূর্ণ প্রত্যাখ্যানটির নিজস্ব
     * বাক্য এখানে।
     */
    branches: {
      heading: 'শাখাসমূহ',
      intro:
        'আপনার ব্যাংক যেসব জায়গায় গ্রাহক নেয়, সেগুলো এখানে। গ্রাহক যেখানে আবেদন করবেন তা বেছে নেওয়ার সময় কেবল চালু শাখাগুলোই দেখানো হয়।',
      add: 'শাখা যোগ করুন',
      edit: 'সম্পাদনা',
      code: 'শাখার কোড',
      name: 'নাম',
      nameEn: 'ইংরেজিতে নাম',
      district: 'জেলা',
      status: 'অবস্থা',
      actions: 'করণীয়',
      open: 'চালু',
      closed: 'বন্ধ',
      close: 'বন্ধ করুন',
      reopen: 'আবার চালু করুন',
      save: 'শাখাটি সংরক্ষণ করুন',
      cancel: 'বাতিল',
      empty: 'এই ব্যাংকের এখনো কোনো শাখা নেই।',
      loadFailed: 'শাখাসমূহ লোড করা যায়নি।',
      saveFailed: 'শাখাটি সংরক্ষণ করা যায়নি।',
      actionFailed: 'শাখাটি পরিবর্তন করা যায়নি।',
      /*
       * যে প্রত্যাখ্যানটির নিজস্ব বাক্য আছে।
       *
       * কর্মী নিয়োজিত থাকা শাখা বন্ধ করা যায় না — সেখানে কর্মরত কর্মীর কাজ থাকবে না।
       * প্রশাসককে সেটা জানতে হবে, কেবল "কিছু একটা ভুল হয়েছে" জানলে যথেষ্ট নয়।
       */
      inUse:
        'এই শাখায় এখনো কর্মী নিয়োজিত আছে। শাখাটি বন্ধ করার আগে তাদের অন্য শাখায় সরান।',
      /*
       * বন্ধ করলে কী হয়, আর কী হয় না।
       */
      closedTitle: 'শাখাটি বন্ধ করা হয়েছে',
      closedBody:
        'গ্রাহকদের আর এই শাখাটি দেখানো হবে না। শাখাটি নিজেই থেকে যাবে, কারণ ইতিমধ্যে দাখিল করা আবেদনগুলো তার নামে রয়েছে।',
      /*
       * কোড বদলানো যায় না কেন।
       *
       * গ্রাহক এই কোডটিই দিয়ে শাখা বেছে নেন, এবং প্রতিটি আবেদনে এই কোড থাকে — তাই
       * কোড বদলালে সেগুলো আবেদন কোথায় যাবে তা হারিয়ে যাবে।
       */
      codeLocked:
        'শাখাটি তৈরি হওয়ার পর কোড বদলানো যায় না — ইতিমধ্যে দাখিল করা আবেদনগুলো সেই কোডেই নামিত।',
      formIntro:
        'গ্রাহক শাখা বেছে নেন কোডটি দেখে, তাই কোডটি ছোট ও পড়ার-যোগ্য হতে হবে।',
      /*
       * অনুসন্ধান ও ছাঁকনি।
       *
       * ব্যাংকের শাখাগুলো বাড়ে; "ধানমন্ডি" বা "BR-003" নামে চেনা প্রশাসক একই শাখাই খুঁজছেন।
       * ছাঁকনিতে কেবল সেই জেলাগুলো আসে যেখানে এই ব্যাংকের শাখা আছে — এই ব্যাংকের শাখা নেই
       * এমন জেলা দেখালে টেবিল খালি দেখাবে, যা মানে হয় "এই ব্যাংকের কোনো শাখা নেই" — আর
       * তার ঠিক উল্টোটাই সত্য।
       */
      search: 'শাখা খুঁজুন',
      filterByDistrict: 'জেলা দিয়ে ছাঁকুন',
      allDistricts: 'সব জেলা',
      noMatches: 'এই অনুসন্ধানের সাথে কোনো শাখা মেলেনি।',
      /*
       * থানা, যা জেলার নিজের থানাগুলো।
       */
      thana: 'থানা',
      chooseDistrict: 'জেলা বেছে নিন',
      chooseThana: 'থানা বেছে নিন',
      chooseDistrictFirst: 'আগে জেলা বেছে নিন',
      /*
       * শাখা কোথায়, গ্রাহকের বোধগম্য ভাষায়।
       */
      address: 'ঠিকানা',
      addressNote:
        'ঐচ্ছিক। গ্রাহক যেন সঠিক জায়গায় যাচ্ছেন তা যাচাই করতে পারেন, তার জন্য দেখানো হয়।',
      /*
       * পুরোনো শাখাগুলো, এবং কেন সেগুলো চিহ্নিত থাকে।
       *
       * থানার ধারণা আসার আগে সেগুলো সিড করা হয়েছিল, তাই সেগুলো কোনো জেলায় বা থানায় নেই — আর
       * গ্রাহককে যেখানে জেলা ও থানা জিজ্ঞেস করা হয়, তাঁকে সেগুলো দেখানোই যায় না। সেগুলো টেবিলে
       * থাকে, কারণ ইতিমধ্যে দাখিল করা আবেদনগুলো সেগুলোর নামে রয়েছে।
       */
      setLocation: 'জেলা ও থানা নির্ধারণ করুন',
      /*
       * গ্রাহককে বেছে নেওয়ার মতো কোনো শাখা নেই।
       *
       * প্রতিটি শাখা হয় বন্ধ, অথবা তার জায়গা নেই — তাই গ্রাহক শাখার ধাপে এসে খালি তালিকা পান।
       * প্রশাসককে তা এখানেই জানতে হবে, গ্রাহকের অভিযোগ থেকে নয়।
       */
      noOfferableTitle: 'গ্রাহককে দেখানোর মতো কোনো শাখা নেই',
      noOfferableBody:
        'গ্রাহককে জিজ্ঞেস করা হয় তিনি কোন জেলা ও কোন থানায় — তাই জেলা ও থানা নেই এমন শাখা দেখানোই যায় না। প্রতিটি শাখা সম্পাদনা করে তার জেলা ও থানা দিন, অথবা নতুন শাখা যোগ করুন।',
      /*
       * জায়গা সংক্রান্ত দুটি প্রত্যাখ্যান।
       *
       * দুটিই প্রশাসকের নিজের করা, তাই দুটিই কী করতে হবে তা বলে দেওয়া দরকার — সার্ভারের
       * ইংরেজি বাক্য নয়।
       */
      thanaNotInDistrict:
        'এই থানাটি আপনার বেছে নেওয়া জেলার মধ্যে নেই। ঐ জেলার থানা বেছে নিন, অথবা জেলা বদলান।',
      duplicateName:
        'এই ব্যাংকের এই থানায় এই নামের শাখা আগে থেকেই আছে। অন্য নাম বেছে নিন, অথবা অন্য থানা বেছে নিন।',
    },

    /*
     * টেন্যান্ট প্রশাসকের রিস্ক ম্যাট্রিক্স।
     *
     * ফ্যাক্টরের নাম সার্ভার থেকে আসে, ব্যাংকের নিজের ভাষায়; এগুলো তার পাশের
     * নাম, এবং সার্ভার প্রত্যাখ্যান করলে প্রশাসক যা পড়েন সেটি।
     */
    riskMatrix: {
      heading: 'রিস্ক ম্যাট্রিক্স',
      weight: 'ওজন',
      missingPoints: '"সংগ্রহ করা হয়নি"-এর পয়েন্ট',
      columnAnswer: 'উত্তর',
      columnPoints: 'পয়েন্ট',
      columnGrade: 'রিস্ক লেভেল',
      columnFloor: 'কোন স্কোর থেকে',
      thresholdsHeading: 'রিস্ক লেভেল',
      weightTotal: 'ওজনগুলোর যোগফল {total}। এটি ১.০০ হতে হবে।',
      thresholdsMustNotOverlap:
        'রিস্ক লেভেলগুলোর শুরুর পয়েন্ট ক্রমানুসারে থাকতে হবে এবং একে অপরের সাথে মিশে যাবে না, নইলে একটি স্কোর একসাথে দুই লেভেলে পড়বে।',
      /*
       * শর্তের লাইন — গ্রাহক উত্তর দেয়, নাকি প্ল্যাটফর্ম নিজে বের করে। এটি
       * প্ল্যাটফর্মের নিজের তালিকার বিষয়, তাই এটি দেখানো হয়, সেট করা হয় না।
       */
      requirementCustomerAnswered: 'শর্ত: গ্রাহক উত্তর দেন',
      requirementDerived: 'শর্ত: প্ল্যাটফর্ম নিজে বের করে',
      save: 'ম্যাট্রিক্স সংরক্ষণ করুন',
      saved: 'রিস্ক ম্যাট্রিক্স সংরক্ষণ করা হয়েছে',
      reset: 'ডিফল্টে ফিরিয়ে আনুন',
      resetConfirm:
        'ম্যাট্রিক্সটি প্ল্যাটফর্মের ডিফল্টে ফিরিয়ে আনবেন? আপনার বর্তমান পয়েন্ট, ওজন ও লেভেল প্রতিস্থাপিত হবে।',
      loadFailed: 'রিস্ক ম্যাট্রিক্স লোড করা যায়নি।',
      saveFailed: 'রিস্ক ম্যাট্রিক্স সংরক্ষণ করা যায়নি।',
      resetFailed: 'রিস্ক ম্যাট্রিক্স ডিফল্টে ফিরিয়ে আনা যায়নি।',
      /*
       * সার্ভারের প্রত্যাখ্যানগুলো, প্রশাসকের নিজের ভাষায়।
       */
      refusalWeights: 'ওজনগুলোর যোগফল ১ হতে হবে।',
      refusalThresholds:
        'রিস্ক লেভেলগুলোর শুরুর পয়েন্ট ক্রমানুসারে থাকতে হবে এবং একে অপরের সাথে মিশে যাবে না।',
      refusalIncomplete:
        'প্রতিটি ফ্যাক্টরে একটি "সংগ্রহ করা হয়নি" উত্তর থাকতে হবে, যাতে আপনি যে প্রশ্নটি করেননি তার মূল্য আপনার বলা মতোই হয়।',
      refusalNumber:
        'ওজন ০-এর নিচে বা ১-এর উপরে হতে পারে না, এবং পয়েন্ট ০-এর নিচে বা ১০০-এর উপরে হতে পারে না।',
      refusalUnknown:
        'ফ্যাক্টর বা উত্তরগুলোর একটি প্ল্যাটফর্মের দেওয়া নয়।',
      refusalMalformed:
        'ম্যাট্রিক্সটি পড়া যায়নি। প্রতিটি ঘরে মান আছে কি না দেখে নিন।',
    },

    webhook: {
      heading: 'ওয়েবহুক',
      intro:
        'গ্রাহকের যাচাইকরণ চেকার অনুমোদন করার পর ব্যাংকের সার্ভারে তথ্য পাঠানোর ব্যবস্থা।',
      enableLabel: 'ওয়েবহুক চালু',
      enableNote:
        'বন্ধ করলে আর কোনো ইভেন্ট পাঠানো হবে না। চালু রাখলে প্রতিটি অনুমোদনের পর একটি ইভেন্ট যাবে।',
      urlLabel: 'ওয়েবহুক ঠিকানা',
      urlNote:
        'যে ঠিকানায় ইভেন্ট পাঠাতে হবে। প্রোডাকশনে HTTPS বাধ্যতামূলক; আন্তঃনেটওয়ার্ক বা লোকাল ঠিকানা গ্রহণ করা হবে না।',
      secretLabel: 'ওয়েবহুক সিক্রেট',
      secretPlaceholder: 'নতুন সিক্রেট লিখুন',
      secretNote:
        'সিক্রেট কখনোই দেখানো হয় না। ব্যাংকের সার্ভার এই সিক্রেট দিয়েই সিগনেচার যাচাই করবে।',
      secretConfigured: 'সিক্রেট সেট করা আছে',
      save: 'সংরক্ষণ করুন',
      saveNote:
        'ঠিকানা ও সিক্রেট একসাথে সংরক্ষণ করে। সিক্রেট খালি রাখলে আগেরটি অপরিবর্তিত থাকবে।',
      rotate: 'সিক্রেট বদলান',
      saved: 'ওয়েবহুক সংরক্ষণ করা হয়েছে',
      savedBody:
        'নতুন ঠিকানা ও সিক্রেট সেভ হয়েছে। এখন থেকে ইভেন্ট এখানেই পাঠানো হবে।',
      rotated: 'সিক্রেট বদলানো হয়েছে',
      rotatedBody:
        'নতুন সিক্রেট সেভ হয়েছে। ব্যাংকের সার্ভারে এখন নতুন সিক্রেট দিয়ে সিগনেচার যাচাই করতে হবে।',
      loadFailed: 'ওয়েবহুক সেটিংস লোড করা যায়নি।',
      saveFailed: 'ওয়েবহুক সেটিংস সংরক্ষণ করা যায়নি।',
      rotateFailed: 'সিক্রেট বদলানো যায়নি।',
      notConfigured: 'এখনো কোনো ওয়েবহুক কনফিগার করা হয়নি।',
      urlRefused: 'ঠিকানাটি গ্রহণ করা হয়নি।',
      secretInvalid: 'সিক্রেট দেওয়া আবশ্যক।',
      statusHeading: 'ডেলিভারির অবস্থা',
      statusIntro: 'শেষ কয়েকটি ডেলিভারির সারাংশ।',
      lastSuccess: 'শেষ সফল ডেলিভারি',
      lastFailure: 'শেষ ব্যর্থ ডেলিভারি',
      successCount: 'সফল ডেলিভারি',
      failureCount: 'ব্যর্থ ডেলিভারি',
      never: 'কখনো নয়',
      logHeading: 'ডেলিভারি লগ',
      logIntro:
        'প্রতিটি ইভেন্টের ডেলিভারির অবস্থা। গ্রাহকের তথ্য এখানে দেখানো হয় না।',
      logLoadFailed: 'ডেলিভারি লগ লোড করা যায়নি।',
      logEmpty: 'এখনো কোনো ডেলিভারি নেই।',
      logEventId: 'ইভেন্ট আইডি',
      logStatus: 'অবস্থা',
      logAttempts: 'চেষ্টা',
      logLastAttempt: 'শেষ চেষ্টা',
      logHttpStatus: 'HTTP কোড',
      logNextRetry: 'পরবর্তী চেষ্টা',
      logError: 'ত্রুটি',
      logActions: 'কাজ',
      retry: 'আবার চেষ্টা করুন',
      previous: 'আগের',
      next: 'পরের',
      none: '—',
      status: {
        PENDING: 'অপেক্ষমাণ',
        PROCESSING: 'চলমান',
        DELIVERED: 'পৌঁছেছে',
        FAILED: 'ব্যর্থ',
      },
      docs: {
        heading: 'ইন্টিগ্রেশন নির্দেশিকা',
        intro:
          'যে প্রতিষ্ঠান ওয়েবহুকের ঠিকানা, সেখানে যা পাঠানো হবে এবং কীভাবে যাচাই করবেন — সব একই পাতায়।',
        triggerHeading: 'কখন ইভেন্ট পাঠানো হয়',
        triggerBody:
          'গ্রাহকের যাচাইকরণ চেকার অনুমোদন করার পর এবং কেবল তখনই। গ্রাহকের জমা দেওয়া, মেকারের পর্যালোচনা বা চেকারের প্রত্যাখ্যানে কোনো ইভেন্ট যায় না।',
        requestHeading: 'অনুরোধ',
        requestBody: 'ইভেন্টটি JSON শরীরে POST অনুরোধে পাঠানো হয়।',
        requestMethod: 'ইভেন্টের ধরন ও আইডি ছাড়াও নিচের হেডারগুলো থাকে।',
        headerEvent: 'ইভেন্টের নাম, যেমন ekyc.accepted',
        headerEventId: 'ইভেন্টের অনন্য আইডি — পুনরায় পাঠানো হলে একই থাকবে',
        headerTimestamp: 'ইভেন্টের সময় (epoch milliseconds)',
        headerSignature:
          'HMAC-SHA256 সিগনেচার — শরীরের সঠিক বাইটগুলোর উপর HMAC, hex আকারে',
        verifyHeading: 'সিগনেচার যাচাই',
        verifyBody:
          'সিক্রেট আপনার কাছেই আছে বলে প্রতিটি ইভেন্ট যাচাই করা উচিত। যাচাই না করলে যে কেউ ইভেন্ট পাঠাতে পারবে।',
        verifyStep1:
          'টাইমস্ট্যাম্প হেডারটি পড়ুন এবং বর্তমান সময়ের সাথে তুলনা করুন। ৫ মিনিটের বেশি পুরনো হলে প্রত্যাখ্যান করুন।',
        verifyStep2:
          'হেডার থেকে সিগনেচার নিন এবং শরীরের যে বাইটগুলো পেয়েছেন ঠিক সেগুলোর উপর HMAC-SHA256 হিসাব করুন।',
        verifyStep3:
          'গণনা করা হেক্স ডিজিস্টটি হেডারের সঙ্গে সময়-স্থির তুলনায় (constant-time) মিলিয়ে নিন।',
        verifyStep4: 'মিলে গেলে ইভেন্টটি গ্রহণ করুন, নইলে প্রত্যাখ্যান করুন এবং লগ করুন।',
        payloadHeading: 'পেলোডের গঠন',
        payloadBody:
          'ঠিক যেভাবে পাঠানো হয়, সেভাবেই নিচে দেখানো হলো। প্রতিটি ধাপের তথ্য ও তার অবস্থা আলাদা করে দেওয়া আছে।',
        stepsHeading: 'ঐচ্ছিক ধাপগুলো',
        stepsBody:
          'একটি ধাপ বন্ধ থাকলে তার তথ্য null হবে এবং অবস্থা NOT_APPLICABLE থাকবে। চালু থাকলে কিন্তু শেষ হয়নি, তখন অবস্থা NOT_COMPLETED থাকবে — দুটি আলাদা।',
        stepCompleted: 'COMPLETED — ধাপটি চালু ছিল এবং সম্পন্ন হয়েছে; তথ্য থাকে।',
        stepNotCompleted:
          'NOT_COMPLETED — ধাপটি চালু ছিল কিন্তু এখনো শেষ হয়নি; তথ্য null।',
        stepNotApplicable:
          'NOT_APPLICABLE — ধাপটি বন্ধ ছিল; তথ্য null।',
        responseHeading: 'আপনার দিক থেকে প্রতিক্রিয়া',
        responseBody:
          'ইভেন্টটি গ্রহণ করলে 2xx দিয়ে উত্তর দিন (যেমন {"received": true})। 2xx না হলে প্ল্যাটফর্ম আবার চেষ্টা করবে।',
        retryHeading: 'পুনরায় চেষ্টা',
        retryBody:
          'ব্যর্থ হলে প্ল্যাটফর্ম স্বয়ংক্রিয়ভাবে আবার চেষ্টা করে — ১ মিনিট, ৫ মিনিট, ৩০ মিনিট, ২ ঘণ্টা ও ১২ ঘণ্টা পর। সর্বোচ্চ ৫ বার চেষ্টা হবে।',
        idempotencyHeading: 'একই ইভেন্ট দুবার গণনা হওয়া',
        idempotencyBody:
          'ইভেন্ট আইডি একই থাকবে, তাই একই ইভেন্ট বারবার পাঠানো হতে পারে। ইভেন্ট আইডি দেখে আপনার সার্ভার যেন একই ইভেন্ট দুবার কাজ না করে তা নিশ্চিত করুন।',
      },
    },
  },

  flow: {
    title: 'যাচাইকরণ প্রক্রিয়া',
    welcome: 'আপনার পরিচয় যাচাই করতে শুরু করুন',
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
      startViaBank: 'নতুন KYC শুরু করতে আপনার ব্যাংক যে লিংক দিয়েছে তা ব্যবহার করুন।',
      /*
        THE MULTI-BANK CHOICE.

        A number can have an unfinished application in more than one bank. The customer
        chooses the BANK, and the list carries the bank's display name only — no
        customer reference, no session id, no phone number. The banks named are the ones
        this number has something in, and no others.
      */
      chooseBankTitle: 'যে ব্যাংকে চালিয়ে যেতে চান সেটি বেছে নিন',
      chooseBankHint:
        'এই মোবাইল নম্বরে একাধিক ব্যাংকে অসম্পূর্ণ আবেদন রয়েছে। যে ব্যাংকে চালিয়ে যেতে চান সেটি বেছে নিন।',
      continueInBank: 'চালিয়ে যান',
      noBankChosen: 'চালিয়ে যেতে একটি ব্যাংক বেছে নিন।',
      /*
        THE TWO SCREENS OF THE RESUME PATH.

        <p><strong>WHY THERE ARE TWO AND NOT ONE FORM WITH BOTH FIELDS.</strong> The code
        does not exist until the platform has sent it, and the platform sends it only when
        the customer gives the number. So the number comes first, on its own screen, and
        the code is asked for on the next one — a single form with both fields would let a
        customer type a code nobody sent them, and then refuse it and tell them it was
        wrong, when the real problem was that it had never been sent.
      */
      phoneTitle: 'আপনার মোবাইল নম্বর দিন',
      phoneHint:
        'আপনি যেখানে ছিলেন সেখান থেকেই আবেদনটি চালিয়ে যেতে পারবেন, তার জন্য আমরা এই নম্বরে একটি যাচাইকরণ কোড পাঠাব।',
      sendOtp: 'OTP পাঠান',
      verifyTitle: 'যাচাইকরণ কোড দিন',
      verifyHint: 'আমরা আপনার মোবাইল নম্বরে {length} সংখ্যার একটি কোড পাঠিয়েছি। নিচে সেটি দিন।',
      verifyOtp: 'OTP যাচাই করুন',
      backToPhone: 'অন্য নম্বর ব্যবহার করুন',
    },
    stepUnknown: 'এই ধাপটি এখনো উপলব্ধ নয়। শাখায় যোগাযোগ করুন।',
    /*
      THE NAVIGATION KEYS.

      <p><strong>WHY THESE EXIST.</strong> The customer moving between steps used to
      happen without a word — the screen changed and nothing said why. A customer who
      pressed Back and saw the phone page again had no way to tell whether the app had
      broken or whether they were meant to be there. These keys say what happened.
    */
    navigation: {
      resumed: 'এই ধাপটি ইতিমধ্যে হয়ে গেছে। আপনাকে যেখানে ছিলেন সেখানে ফিরিয়ে নেওয়া হচ্ছে।',
      savedAnswerRestored: 'আপনার আগের উত্তরটি পূরণ করা হয়েছে। আপনি তা পরিবর্তন করতে পারেন।',
      submitting: 'আপনার উত্তর পাঠানো হচ্ছে…',
    },
    steps: {
      PHONE_OTP: 'মোবাইল নম্বর যাচাই',
      ID_VERIFICATION: 'পরিচয়পত্র যাচাই',
      LIVENESS: 'জীবিত সত্যায়ন',
      FACE_MATCH: 'মুখের মিল',
      QUESTIONNAIRE: 'প্রশ্নাবলি',
      NID_VERIFICATION: 'জাতীয় পরিচয়পত্র যাচাই',
      FACE_VERIFICATION: 'মুখ যাচাই',
      PROOF_OF_ADDRESS: 'ঠিকানার প্রমাণ',
      E_SIGNATURE: 'স্বাক্ষর',
      EMAIL_OTP: 'ইমেইল যাচাই',
      BRANCH_DETAILS: 'শাখা নির্বাচন',
      CUSTOMER_INFORMATION: 'আপনার ব্যক্তিগত তথ্য',
      ACCOUNT_TYPE: 'অ্যাকাউন্টের ধরন',
      ACCOUNT_INFORMATION: 'অ্যাকাউন্টের তথ্য',
      NOMINEE_INFORMATION: 'নমিনির তথ্য',
      SERVICE_ENROLLMENT: 'সেবা ও শর্তাবলি',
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
      /*
        THE SEND FAILED, AND THE CLIENT DOES NOT KNOW WHY.

        <p>The server's own codes each carry their own message, and the client asks for
        it by code. This is the fallback for a code the client does not recognise — the
        customer is told the code could not be sent, and that is TRUE, without the app
        showing a raw identifier or an internal sentence.
      */
      sendFailed: 'কোড পাঠানো যায়নি। নম্বরটি যাচাই করে আবার চেষ্টা করুন।',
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
      photoTaken: 'ছবি তোলা হয়েছে। এটি পাঠিয়ে দিন, আমরা আপনার পরিচয়পত্রের তথ্যগুলো পড়ে নেব।',
      qualityFailed: 'ছবিটির মান ঠিক মতো হয়নি। আবার তুলুন।',
      blurry: 'ছবিটি ঝাপসা। ফোনটি স্থির রাখুন আর আবার তুলুন।',
      glare: 'ছবিতে আলোর প্রতিফলন পড়েছে। আলো সরাসরি না পড়ে এমন জায়গায় তুলুন।',
      tooDark: 'ছবিটি খুব অন্ধকার। আরও আলোর জায়গায় তুলুন।',
      tooBright: 'ছবিটি খুব উজ্জ্বল। সরাসরি রোদ এড়িয়ে তুলুন।',
      lowContrast: 'ছবিতে পরিষ্কার লেখা দেখা যাচ্ছে না। পরিষ্কার আলোর মধ্যে তুলুন।',
      documentCutOff: 'পরিচয়পত্রের একটি প্রান্ত ছবির বাইরে। ফোনটি একটু দূরে রেখে তুলুন।',
      documentNotDetected: 'পরিচয়পত্রটি খুঁজে পাওয়া যায়নি। সমতল, পরিষ্কার জায়গায় ছবি তুলুন।',
    },
    /*
      THE NID STEP'S OWN COPY.

      <p><strong>WHY THE NID STEP HAS ITS OWN NAMESPACE AND DOES NOT REUSE THE
      DOCUMENT'S.</strong> The two steps photograph different things — an identity
      document and a national identity card — and their copy names the thing being
      photographed. "Your identity document" is not true of a NID card, so reusing the
      document's words here would tell the customer to photograph the wrong thing.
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
      next: 'পরবর্তী ধাপে যান',
      yes: 'হ্যাঁ',
      no: 'না',
      chooseOne: 'একটি বেছে নিন',
      required: 'এই তথ্যটি পূরণ করা আবশ্যক।',
      invalid: 'তথ্যটি সঠিক আকারে নেই। দয়া করে দেখুন।',
      sameAsPresentApplied: 'আপনার স্থায়ী ঠিকানা বর্তমান ঠিকানার মতোই রাখা হয়েছে।',
      stepUnavailable:
        'এই ধাপটি এখন উপলব্ধ নেই। পিছনে গিয়ে আবার চেষ্টা করুন, অথবা আপনার ব্যাংকের সাথে যোগাযোগ করুন।',
      customerInformation: {
        description:
          'আপনার সম্পর্কে বলুন। আপনার পরিচয়পত্র থেকে যা পড়েছি তা আমরা ইতিমধ্যে বসিয়ে দিয়েছি — দয়া করে দেখে নিন এবং ভুল থাকলে সংশোধন করুন।',
      },
      accountType: {
        label: 'আপনি কোন ধরনের অ্যাকাউন্ট খুলতে চান?',
        description: 'আপনি যে ধরনের অ্যাকাউন্ট খুলতে চান তা বেছে নিন।',
      },
      accountInformation: {
        description: 'অ্যাকাউন্টটি কীভাবে পরিচালিত হবে তা জানান।',
        currency: 'মুদ্রা',
        initialDeposit: 'প্রাথমিক জমা',
        maximum: 'আমরা সর্বোচ্চ {maximum} গ্রহণ করতে পারি।',
        modeOfOperation: 'অ্যাকাউন্টটি কে পরিচালনা করবেন?',
      },
      nominee: {
        description:
          'আপনার অবস্থিতার অস্বাভাবিক দশায় ব্যালেন্স উত্তরাধিকার পেতে যাদের নাম দিতে চান তাদের নাম লিখুন। তাদের শতাংশের যোগ {required} শতাংশ হতে হবে।',
        title: 'নমিনি {index}',
        fullName: 'পূর্ণ নাম',
        relationship: 'আপনার সাথে সম্পর্ক',
        dateOfBirth: 'জন্ম তারিখ',
        nidOrBirthCertificateNo: 'নিড বা জন্ম নিবন্ধন নম্বর',
        address: 'ঠিকানা',
        sharePercentage: 'ব্যালেন্সের শতাংশ',
        guardianName: 'অভিভাবকের নাম',
        guardianRelationship: 'অভিভাবকের সম্পর্ক',
        add: 'আরেকজন নমিনি যোগ করুন',
        remove: 'এই নমিনিকে সরান',
        total: 'মোট শতাংশ: {required} এর মধ্যে {total}',
        totalHint: 'শতাংশের যোগ {required} শতাংশ হতে হবে।',
        totalMismatch:
          'শতাংশের যোগ {total}। এটি {required} শতাংশ হতে হবে।',
        minimum: 'আপনাকে অন্তত {count} জন নমিনির নাম দিতে হবে।',
        maximum: 'আপনি সর্বোচ্চ {count} জন নমিনির নাম দিতে পারেন।',
        guardianRequired:
          '১৮ বছরের কম বয়সী নমিনির জন্য অভিভাবকের নাম দিতে হবে। দয়া করে অভিভাবকের তথ্য দিন।',
      },
      serviceEnrollment: {
        description: 'এই অ্যাকাউন্টে যে সেবাগুলো চান তা বেছে নিন।',
      },
    },
    nid: {
      uploadTitle: 'জাতীয় পরিচয়পত্রের ছবি তুলুন',
      uploadDescription: 'আপনার জাতীয় পরিচয়পত্রের সামনের দিকের ছবি তুলুন।',
      bothSidesDescription:
        'আমাদের আপনার পরিচয়পত্রের দুই পাশের ছবি দরকার — সামনের এবং পিছনের। একবারে একটি করে তুলুন।',
      frontLabel: 'পরিচয়পত্রের সামনের দিক',
      backLabel: 'পরিচয়পত্রের পিছনের দিক',
      takeSide: '{side} তুলুন',
      takePhoto: 'ছবি তুলুন',
      cameraLabel: 'আপনার জাতীয় পরিচয়পত্রের ছবি',
      frameGuide: 'পরিচয়পত্রটি ফ্রেমের মধ্যে রাখুন',
      retake: 'আবার তুলুন',
      usePhoto: 'এই ছবি ব্যবহার করুন',
      photoTaken: 'ছবি তোলা হয়েছে।',
      uploaded: 'ছবিটি পৌঁছে গেছে।',
      bothSidesNeeded: 'অনুগ্রহ করে পরিচয়পত্রের দুই পাশের ছবি তুলুন।',
      cancelSide: 'ফিরে যান',
      submit: 'ছবিগুলো পাঠান',
      uploadFailed: 'ছবিটি পাঠানো যায়নি। আবার চেষ্টা করুন।',
      qualityFailed: 'ছবিটির মান ঠিক মতো হয়নি। আবার তুলুন।',
      devBypass:
        'ক্যামেরা নেই? ছবি ছাড়াই এগিয়ে যান (পরীক্ষার জন্য)। আমরা তবুও পরিচয়পত্রটি যাচাই করব।',
      /*
        THE CARD'S OWN QUALITY VOCABULARY.

        <p><strong>WHY THE BANGLA SAYS "কার্ড" AND NOT "পরিচয়পত্র".</strong> পরিচয়পত্র is the
        word for the identity DOCUMENT, and it is the word this message must NOT use —
        telling a customer that the edge of a document is outside the photo, when what they
        are holding is a card, is the bug. কার্ড is the word a Bangla speaker actually uses
        for a card, and it is already in this catalogue (ডেবিট কার্ড).

        <p><strong>AND WHY THE PHOTOGRAPH-LEVEL ONES ARE THE SAME AS THE DOCUMENT'S.</strong>
        "ছবিটি ঝাপসা" describes the photograph, not the thing photographed, and Bangla has no
        distinct way to say it for a card.
      */
      blurry: 'ছবিটি ঝাপসা। ফোনটি স্থির রাখুন আর আবার তুলুন।',
      glare: 'ছবিতে আলোর প্রতিফলন পড়েছে। আলো সরাসরি না পড়ে এমন জায়গায় তুলুন।',
      tooDark: 'ছবিটি খুব অন্ধকার। আরও আলোর জায়গায় তুলুন।',
      tooBright: 'ছবিটি খুব উজ্জ্বল। সরাসরি রোদ এড়িয়ে তুলুন।',
      lowContrast: 'ছবিতে পরিষ্কার লেখা দেখা যাচ্ছে না। পরিষ্কার আলোর মধ্যে তুলুন।',
      cardCutOff: 'কার্ডের একটি প্রান্ত ছবির বাইরে। ফোনটি একটু দূরে রেখে তুলুন।',
      cardNotDetected: 'কার্ডটি খুঁজে পাওয়া যায়নি। সমতল, পরিষ্কার জায়গায় ছবি তুলুন।',
    },
    fieldReview: {
      title: 'পরিচয়পত্রের তথ্য দেখুন',
      description:
        'ছবি থেকে পড়া তথ্য নিচে দেখানো হয়েছে। কোনো তথ্য ভুল হলে সেটি ঠিক করে দিন — মূল লেখা কপি করে রাখা হবে, তাই সংশোধনের পরও আগের লেখা দেখা যাবে।',
      summary: 'কিছু তথ্য পরিষ্কারভাবে পড়া যায়নি। ওগুলো দেখে নিয়ে ঠিক করুন বা ঠিক থাকলে সেভাবেই রাখুন।',
      checkThisField: 'এই তথ্যটি পরিষ্কারভাবে পড়া যায়নি। পরিচয়পত্রের সাথে মিলিয়ে দেখুন।',
      criticalField: 'এই তথ্যটি গুরুত্বপূর্ণ',
      originalValue: 'প্রথমে যেমন ছিল',
      highRiskNotice:
        'গুরুত্বপূর্ণ তথ্য সংশোধন করলে আপনার আবেদনটি উচ্চ ঝুঁকিতে চিহ্নিত হবে এবং ব্যাংকের একজন কর্মকর্তা সেটি দেখে সিদ্ধান্ত নেবেন। এটি স্বাভাবিক — ভুল পড়া থাকলে সংশোধন করাই উচিত।',
      submit: 'সংশোধনগুলো জমা দিন',
      noFields:
        'পরিচয়পত্রের কোনো তথ্য পড়া যায়নি। পরিচয়পত্রের ছবিটি আরেকবার তুলে দেখুন, না হলে শাখায় জানান।',
      rulesTitle: 'সংশোধনের নিয়ম',
      ruleNotEmpty: 'কোনো তথ্য খালি রাখা যাবে না।',
      ruleDate: 'জন্ম তারিখ ১৯০০ সালের পরের এবং আজকের তারিখের আগের কোনো তারিখ হতে হবে।',
      ruleDocumentNumber: 'পরিচয়পত্র নম্বরে অক্ষর ও সংখ্যা থাকতে হবে।',
      fullName: 'নাম',
      dateOfBirth: 'জন্ম তারিখ',
      documentNumber: 'পরিচয়পত্র নম্বর',
      nationality: 'জাতীয়তা',
      fatherName: 'পিতার নাম',
      motherName: 'মাতার নাম',
      dateOfExpiry: 'মেয়াদোত্তীর্ণের তারিখ',
      address: 'ঠিকানা',
      errorEmpty: 'এই তথ্যটি খালি রাখা যাবে না। পরিচয়পত্রে যা আছে তা লিখুন।',
      errorInvalidDate: 'তারিখটি বোঝা যায়নি। যেমন ১৫.০১.১৯৯০ — এভাবে লিখুন।',
      errorImplausibleDate:
        'এই তারিখটি সম্ভব নয়। পরিচয়পত্রে যে জন্ম তারিখ লেখা আছে সেটিই লিখুন।',
      errorInvalidDocumentNumber:
        'পরিচয়পত্র নম্বরটি সঠিক মনে হচ্ছে না। পরিচয়পত্রের নম্বরটি হুবহু লিখুন।',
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
      blurry: 'ছবিটি ঝাপসা। ফোনটি স্থির রাখুন আর আবার তুলুন।',
      glare: 'ছবিতে আলোর প্রতিফলন পড়েছে। আলো থেকে একটু সরে গিয়ে আবার তুলুন।',
      tooDark: 'ছবিটি খুব অন্ধকার। আরও আলোর জায়গায় গিয়ে আবার তুলুন।',
      tooBright: 'ছবিটি খুব উজ্জ্বল। সরাসরি আলো থেকে একটু সরে গিয়ে আবার তুলুন।',
      lowContrast: 'ছবিতে আপনার মুখ পরিষ্কার দেখা যাচ্ছে না। আরও আলোর জায়গায় গিয়ে আবার তুলুন।',
      faceNotFramed: 'ফ্রেমে আপনার মুখ পরিষ্কার দেখা যাচ্ছে না। একটু পিছিয়ে গিয়ে আবার তুলুন।',
      whyFaceMatch:
        'আমরা আপনার সেলফি আপনার পরিচয়পত্রের ছবির সাথে মিলিয়ে দেখি। এটি নিশ্চিত করে যে আবেদনটি আপনারই।',
      cameraLabel: 'আপনার সেলফি',
      failed: 'যাচাইকরণ ব্যর্থ হয়েছে। আবার তুলুন, না হলে শাখায় যোগাযোগ করুন।',
      notMatched:
        'যাচাইকরণ সম্পূর্ণ করা যায়নি। ব্যাংকের প্রতিনিধি আপনার সাথে যোগাযোগ করবেন।',
      selfieGuide: 'সরাসরি ক্যামেরার দিকে তাকান',
      retake: 'আবার তুলুন',
      uploaded: 'আপনার ছবি পৌঁছে গেছে।',
      uploadFailed: 'ছবিটি পাঠানো যায়নি। আবার চেষ্টা করুন।',
      submitSelfie: 'ছবিটি পাঠান',
      devBypass:
        'ক্যামেরা নেই? ছবি ছাড়াই এগিয়ে যান (পরীক্ষার জন্য)। আমরা তবুও ছবিটি যাচাই করব।',
      whyFaceVerification:
        'আমরা এটি জানতে চাই যে আপনি সত্যিই আপনি। আপনার ছবি আপনার পরিচয়পত্রের ছবির সাথে মিলিয়ে দেখা হয়, যাতে কেউ অন্যের পরিচয় ব্যবহার করতে না পারে।',
      faceVerificationDescription:
        'ক্যামেরার দিকে তাকিয়ে নিজের ছবি তুলুন। মুখটি ফ্রেমের মধ্যে রাখার কথা মনে রাখবেন।',
      uploadInstead: 'ছবি আপলোড করুন',
      uploadInsteadHint:
        'ক্যামেরা কাজ না করলে এই ডিভাইস থেকে আপনার মুখের একটি ছবি বেছে নিন।',
      uploadTooLarge: 'ছবিটি অনেক বড়। ছোট একটি ছবি বেছে নিন।',
      uploadNotAnImage: 'ফাইলটি একটি ছবি নয়। একটি JPG বা PNG ছবি বেছে নিন।',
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
      noBranches: 'এই ব্যাংকে এখনো কোনো শাখা নেই। অনুগ্রহ করে ব্যাংকের সাথে যোগাযোগ করুন।',
      noBranchAssigned:
        'ব্যাংক এখনো কোন শাখা ব্যবহার করতে হবে তা জানায়নি। অনুগ্রহ করে ব্যাংকের সাথে যোগাযোগ করুন।',
      /*
       * তিনটি প্রশ্ন।
       *
       * শাখা একটি জায়গা, আর জায়গা হলো জেলা ও থানা। গ্রাহককে জিজ্ঞেস করা হয় তিনি কোথায়,
       * তারপর কোন থানায়, তারপর কোন শাখায় — তাই প্রতিটি উত্তরের পর আরেকটি উত্তর আসে, আর
       * গ্রাহককে এমন শাখা দেখানো হয় না যা তাকে চিনতে হবে।
       */
      district: 'জেলা',
      districtRequired: 'আপনার জেলা বেছে নিন।',
      chooseDistrict: 'আপনার জেলা বেছে নিন',
      chooseDistrictFirst: 'আগে জেলা বেছে নিন',
      thana: 'থানা',
      thanaRequired: 'আপনার থানা বেছে নিন।',
      chooseThana: 'আপনার থানা বেছে নিন',
      chooseThanaFirst: 'আগে জেলা ও থানা বেছে নিন।',
      branch: 'শাখা',
      /*
       * যে শাখা বেছে নিয়েছিলেন সেটি আর নেই।
       *
       * ব্যাংক সেটি বন্ধ করেছে, বা সরিয়েছে। গ্রাহক নতুন কিছু বেছে না না পর্যন্ত তাঁর উত্তর
       * যা ছিল তাই থাকে — কিন্তু তা জমা দেওয়া যায় না, কারণ ব্যাংক আর সেখানে আবেদন নেয় না।
       */
      savedBranchGoneTitle: 'আপনার বেছে নেওয়া শাখাটি আর নেই',
      savedBranchGoneBody:
        'এই ব্যাংক আর সেই শাখায় আবেদন নেয় না। অনুগ্রহ করে অন্য একটি শাখা বেছে নিন।',
    },
    submit: {
      title: 'আপনার তথ্য জমা দিন',
      description: 'জমা দেওয়ার পর আপনার আবেদন পর্যালোচনা করা হবে। ফল জানাতে ব্যাংক আপনার সাথে যোগাযোগ করবে।',
      /*
        THE THANK-YOU.

        <p>ধন্যবাদ — এখানেই শেষ। আবেদন জমা হয়ে গেছে। অবস্থা দেখানো হয় না: অবস্থাটি ব্যাংকের
        অভ্যন্তরীণ কাজ, এবং গ্রাহকের জানার বিষয় নয়।
      */
      success: 'ধন্যবাদ। ব্যাংক আপনার সাথে যোগাযোগ করবে।',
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
      'এই ধাপটি ইতিমধ্যে হয়ে গেছে। আপনাকে পরের প্রয়োজনীয় ধাপে নিয়ে যাওয়া হচ্ছে।',
    SESSION_EXPIRED: 'আপনার সেশনের মেয়াদ শেষ হয়েছে। আবার শুরু করতে চাইলে শাখায় যোগাযোগ করুন।',
    RATE_LIMITED: 'অনেকবার চেষ্টা করা হয়েছে। কিছুক্ষণ অপেক্ষা করে আবার চেষ্টা করুন।',
    VALIDATION_FAILED: 'কিছু তথ্য ঠিক নেই। নিচের ক্ষেত্রগুলো দেখে আবার পূরণ করুন।',
    /*
      THE SESSION-SCOPED CODES.

      These are NESTED and not flat, and that is forced by the shape of the server's
      codes. The codes in this group are dotted — `session.resume_already_submitted` —
      and the catalogue is walked one dotted segment at a time. So the code becomes the
      key `errors.session.resume_already_submitted`, and the tree needs a `session`
      group under `errors` for the walk to reach it.
    */
    session: {
      resume_already_submitted:
        'আপনার আবেদন ইতিমধ্যে জমা হয়েছে, তাই তা আবার খোলা যাবে না। বর্তমান অবস্থা: {status}।',
      resume_not_resumable: 'এই আবেদনটি আবার খোলা যাবে না। অনুগ্রহ করে নতুন একটি শুরু করুন।',
      resume_expired: 'এই আবেদনের মেয়াদ শেষ হয়েছে। অনুগ্রহ করে নতুন একটি শুরু করুন।',
      resume_otp_invalid: 'কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।',
      resume_otp_locked: 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন আবেদন দিয়ে আবার চেষ্টা করুন।',
      resume_otp_resend_limit:
        'এই নম্বরে অনেকবার কোড পাঠানো হয়েছে। এক ঘণ্টা অপেক্ষা করে আবার চেষ্টা করুন।',
      resume_invalid_contact: 'এটি এমন মোবাইল নম্বর নয় যা আমরা ব্যবহার করতে পারি। অনুগ্রহ করে যাচাই করুন।',
      /*
        THE SUBMITTED-APPLICATION CODE FOR THE STEP PATH.

        <p>The resume path has its own message, and this is the STEP path's. A customer
        who comes back to a submitted application through the flow — rather than through
        the resume link — is told the same thing: the application exists, it cannot be
        changed, and here is its status.
      */
      step_application_submitted:
        'আপনার আবেদন ইতিমধ্যে জমা হয়েছে, তাই তা আর পরিবর্তন করা যাবে না। বর্তমান অবস্থা: {status}।',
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
        'এই মোবাইল নম্বরে এই ব্যাংকে ইতিমধ্যে একটি KYC সম্পন্ন হয়েছে, তাই নতুন করে শুরু করা যাবে না। বর্তমান অবস্থা: {status}।',
      /*
        THE OTP CODES, AND WHY THEY ARE HERE.

        <p><strong>THE "SEND CODE" BUTTON CAN RAISE THESE.</strong> Sending a code is a
        request to the server to DELIVER one, so it fails for reasons that verifying a
        code cannot — the number may not be one the platform can use, or too many codes
        may already have been sent to it. Each message names the customer's action:
        check the number, or wait.
      */
      otp_invalid_contact:
        'এটি এমন মোবাইল নম্বর নয় যা আমরা ব্যবহার করতে পারি। অনুগ্রহ করে যাচাই করুন।',
      otp_resend_limit:
        'এই নম্বরে অনেকবার কোড পাঠানো হয়েছে। অনুগ্রহ করে অপেক্ষা করে আবার চেষ্টা করুন।',
      otp_locked: 'অনেকবার ভুল কোড দেওয়া হয়েছে। নতুন কোড চাওয়ার আগে অনুগ্রহ করে অপেক্ষা করুন।',
      otp_invalid: 'কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।',
      otp_expired: 'কোডের মেয়াদ শেষ হয়েছে। নতুন কোড চেয়ে আবার শুরু করুন।',
      otp_code_required: 'কোডটি সঠিক নয়। আবার লিখুন, না হলে নতুন কোড চাইুন।',
    },
  },
};
