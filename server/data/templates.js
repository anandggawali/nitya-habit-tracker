export const HABIT_TEMPLATES = [
  // General Habits
  {
    id: 'tpl_reading',
    category: 'general',
    icon: 'book',
    color: '#0F766E',
    frequency: 'daily',
    timesOfDay: ['21:00'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Read 20 Minutes', hi: '20 मिनट पुस्तक पढ़ें', mr: '20 मिनिटे पुस्तक वाचा' },
    notes: {
      en: 'Wind down before bed with a calm book.',
      hi: 'सोने से पहले एक शांत पुस्तक पढ़कर मन को आराम दें।',
      mr: 'झोपण्यापूर्वी एखादे शांत पुस्तक वाचून मनाला विश्रांती द्या.'
    }
  },
  {
    id: 'tpl_gratitude',
    category: 'general',
    icon: 'heart',
    color: '#0D9488',
    frequency: 'daily',
    timesOfDay: ['22:00'],
    preReminderMin: 5,
    postFollowupMin: 10,
    isCritical: false,
    title: { en: 'Gratitude Journal', hi: 'कृतज्ञता डायरी', mr: 'कृतज्ञता दैनंदिनी' },
    notes: {
      en: 'Write 3 small things that went well today.',
      hi: 'आज जो 3 अच्छी बातें हुईं, उन्हें लिखें।',
      mr: 'आज घडलेल्या 3 चांगल्या गोष्टी लिहून ठेवा.'
    }
  },
  {
    id: 'tpl_weekly_review',
    category: 'general',
    icon: 'calendar',
    color: '#0284C7',
    frequency: 'weekly',
    daysOfWeek: [0],
    timesOfDay: ['18:00'],
    preReminderMin: 15,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Weekly Reflection & Plan', hi: 'साप्ताहिक समीक्षा और योजना', mr: 'साप्ताहिक आढावा आणि नियोजन' },
    notes: {
      en: 'Review wins and adjust next week routines.',
      hi: 'सप्ताह की सफलताएं देखें और अगले सप्ताह की योजना बनाएं।',
      mr: 'या आठवड्याचे यश पहा आणि पुढच्या आठवड्याचे नियोजन करा.'
    }
  },

  // Daily Routines
  {
    id: 'tpl_morning_stretch',
    category: 'routine',
    icon: 'sun',
    color: '#6366F1',
    frequency: 'daily',
    timesOfDay: ['06:30'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Morning Wake-up & Stretch', hi: 'सुबह की स्ट्रेचिंग', mr: 'सकाळची स्ट्रेचिंग' },
    notes: {
      en: '5–10 minutes of gentle neck, shoulder & back stretches.',
      hi: '5–10 मिनट हल्की गर्दन, कंधे और पीठ की स्ट्रेचिंग।',
      mr: '5–10 मिनिटे मान, खांदे आणि पाठीची हलकी स्ट्रेचिंग.'
    }
  },
  {
    id: 'tpl_screen_free',
    category: 'routine',
    icon: 'moon',
    color: '#4F46E5',
    frequency: 'daily',
    timesOfDay: ['22:30'],
    preReminderMin: 15,
    postFollowupMin: 10,
    isCritical: false,
    title: { en: 'Lights Out & Sleep Routine', hi: 'समय पर सोने की दिनचर्या', mr: 'वेळेवर झोपण्याची दिनचर्या' },
    notes: {
      en: 'Put phone away 30 minutes before sleeping.',
      hi: 'सोने से 30 मिनट पहले फोन दूर रखें।',
      mr: 'झोपण्यापूर्वी 30 मिनिटे फोन बाजूला ठेवा.'
    }
  },
  {
    id: 'tpl_monthly_check',
    category: 'routine',
    icon: 'clipboard',
    color: '#7C3AED',
    frequency: 'monthly',
    dayOfMonth: 1,
    timesOfDay: ['09:00'],
    preReminderMin: 15,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Monthly Refill & Vitals Check', hi: 'मासिक दवा रीफिल व जांच', mr: 'मासिक औषध रीफिल व तपासणी' },
    notes: {
      en: 'Check prescription refills and log monthly weight/BP.',
      hi: 'दवाइयों का स्टॉक जांचें और मासिक वजन/बीपी दर्ज करें।',
      mr: 'औषधांचा साठा तपासा आणि मासिक वजन/बीपी नोंदवा.'
    }
  },

  // Medicines / Prescriptions
  {
    id: 'tpl_bp_med',
    category: 'medicine',
    icon: 'pill',
    color: '#E11D48',
    frequency: 'daily',
    timesOfDay: ['08:00'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: true,
    title: { en: 'Blood Pressure Medication', hi: 'रक्तचाप (बीपी) की दवा', mr: 'रक्तदाबाचे (बीपी) औषध' },
    notes: {
      en: 'Take 1 tablet with water after light breakfast as prescribed.',
      hi: 'डॉक्टर के अनुसार हल्के नाश्ते के बाद पानी के साथ 1 गोली लें।',
      mr: 'डॉक्टरांच्या सल्ल्यानुसार हलक्या नाश्त्यानंतर पाण्यासोबत 1 गोळी घ्या.'
    }
  },
  {
    id: 'tpl_vitamin_d',
    category: 'medicine',
    icon: 'pill',
    color: '#DB2777',
    frequency: 'weekly',
    daysOfWeek: [0],
    timesOfDay: ['09:00'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Vitamin D3 Supplement', hi: 'विटामिन D3 सप्लीमेंट', mr: 'व्हिटॅमिन D3 गोळी' },
    notes: {
      en: 'Once weekly after a meal for better absorption.',
      hi: 'बेहतर अवशोषण के लिए सप्ताह में एक बार भोजन के बाद लें।',
      mr: 'चांगल्या शोषणासाठी आठवड्यातून एकदा जेवणानंतर घ्या.'
    }
  },
  {
    id: 'tpl_evening_med',
    category: 'medicine',
    icon: 'pill',
    color: '#BE123C',
    frequency: 'daily',
    timesOfDay: ['20:30'],
    preReminderMin: 15,
    postFollowupMin: 10,
    isCritical: true,
    title: { en: 'Evening Prescription Dose', hi: 'शाम की निर्धारित दवा', mr: 'संध्याकाळचा औषध डोस' },
    notes: {
      en: 'Take after dinner; never double a missed dose.',
      hi: 'रात के खाने के बाद लें; छूटी हुई खुराक दोगुनी न करें।',
      mr: 'रात्रीच्या जेवणानंतर घ्या; चुकलेला डोस दुप्पट करू नका.'
    }
  },

  // Health Plans
  {
    id: 'tpl_morning_walk',
    category: 'health',
    icon: 'activity',
    color: '#059669',
    frequency: 'daily',
    timesOfDay: ['07:00'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: '30-Min Brisk Walk', hi: '30 मिनट तेज सैर', mr: '30 मिनिटे वेगवान चालणे' },
    notes: {
      en: 'Aim for steady pace in fresh morning air.',
      hi: 'सुबह की ताजी हवा में मध्यम गति से टहलें।',
      mr: 'सकाळच्या ताज्या हवेत नियमित वेगाने चाला.'
    }
  },
  {
    id: 'tpl_bp_reading',
    category: 'health',
    icon: 'pulse',
    color: '#10B981',
    frequency: 'daily',
    timesOfDay: ['07:45'],
    preReminderMin: 5,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Check Blood Pressure / Sugar', hi: 'बीपी / शुगर की जांच', mr: 'बीपी / शुगर तपासणी' },
    notes: {
      en: 'Rest quietly for 5 minutes before taking the reading.',
      hi: 'जांच से पहले 5 मिनट शांत बैठकर आराम करें।',
      mr: 'तपासणीपूर्वी 5 मिनिटे शांत बसून विश्रांती घ्या.'
    }
  },
  {
    id: 'tpl_pranayama',
    category: 'health',
    icon: 'wind',
    color: '#047857',
    frequency: 'daily',
    timesOfDay: ['06:45'],
    preReminderMin: 5,
    postFollowupMin: 10,
    isCritical: false,
    title: { en: '10-Min Breathing & Pranayama', hi: '10 मिनट प्राणायाम व ध्यान', mr: '10 मिनिटे प्राणायाम व ध्यान' },
    notes: {
      en: 'Anulom Vilom and deep belly breathing for calm focus.',
      hi: 'मन की शांति के लिए अनुलोम-विलोम और गहरी सांसें।',
      mr: 'मनाच्या शांततेसाठी अनुलोम-विलोम आणि दीर्घ श्वसन.'
    }
  },

  // Diet Plans
  {
    id: 'tpl_hydration',
    category: 'diet',
    icon: 'droplet',
    color: '#D97706',
    frequency: 'daily',
    timesOfDay: ['09:30', '14:00'],
    preReminderMin: 5,
    postFollowupMin: 10,
    isCritical: false,
    title: { en: 'Drink 2 Glasses of Water', hi: '2 गिलास पानी पिएं', mr: '2 ग्लास पाणी प्या' },
    notes: {
      en: 'Stay hydrated steadily across morning and afternoon.',
      hi: 'सुबह और दोपहर में नियमित रूप से पानी पीकर हाइड्रेटेड रहें।',
      mr: 'सकाळी आणि दुपारी नियमित पाणी पिऊन हायड्रेटेड राहा.'
    }
  },
  {
    id: 'tpl_healthy_breakfast',
    category: 'diet',
    icon: 'utensils',
    color: '#EA580C',
    frequency: 'daily',
    timesOfDay: ['08:15'],
    preReminderMin: 10,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Balanced Protein Breakfast', hi: 'पौष्टिक प्रोटीन नाश्ता', mr: 'संतुलित प्रथिनयुक्त नाश्ता' },
    notes: {
      en: 'Include oats, sprouts, eggs, or dal chilla with fruit.',
      hi: 'ओट्स, अंकुरित अनाज, या फल के साथ संतुलित नाश्ता करें।',
      mr: 'ओट्स, मोड आलेली कडधान्ये किंवा फळांसह संतुलित नाश्ता घ्या.'
    }
  },
  {
    id: 'tpl_evening_fruit',
    category: 'diet',
    icon: 'apple',
    color: '#B45309',
    frequency: 'daily',
    timesOfDay: ['17:00'],
    preReminderMin: 5,
    postFollowupMin: 15,
    isCritical: false,
    title: { en: 'Seasonal Fruit & Nuts Snack', hi: 'मौसमी फल और सूखे मेवे', mr: 'हंगामी फळे आणि सुका मेवा' },
    notes: {
      en: 'Replace fried snacks with fresh fruit and soaked almonds.',
      hi: 'तले हुए नाश्ते की जगह ताजे फल और भीगे बादाम लें।',
      mr: 'तळलेल्या पदार्थांऐवजी ताजी फळे आणि भिजवलेले बदाम खा.'
    }
  }
];
