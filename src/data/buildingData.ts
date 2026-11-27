export type FloorId = 'ground' | 'first' | 'second' | 'third';

export type RoomCategory =
  | 'auditorium'
  | 'hall'
  | 'administration'
  | 'department'
  | 'facility'
  | 'entrance';

export type ViewStructureMode = 'assembled' | 'transparent' | 'exploded' | 'cutaway';

export interface FloorMeta {
  id: FloorId;
  index: number;
  label: string;
  shortLabel: string;
  elevationY: number;
  summary: string;
}

export interface RoomVisualMedia {
  primaryUrl: string;
  secondaryUrl?: string;
  title: string;
  subtitle: string;
  panoramaHint: string;
  defaultTab?: 'panorama' | 'photo';
  isPortrait?: boolean;
  secondaryLabel?: string;
  primaryLabel?: string;
}

export interface IndoorRoom {
  id: string;
  code: string;
  name: string;
  floorId: FloorId;
  wing: 'core' | 'east' | 'west';
  zone?: 'front-stairs' | 'back-stairs' | 'center' | 'wing';
  category: RoomCategory;
  position: [number, number, number];
  nodeId: string;
  capacity?: number;
  description: string;
  hours?: string;
  characterName?: string;
  markerGender?: 'female' | 'male';
}

export interface NavNode {
  id: string;
  floorId: FloorId;
  position: [number, number, number];
  label: string;
  kind: 'corridor' | 'stair' | 'elevator' | 'room' | 'entrance';
}

export interface NavEdge {
  from: string;
  to: string;
  kind: 'walk' | 'stair' | 'elevator';
}

export const FLOOR_HEIGHT = 4.2;

export const FLOORS: FloorMeta[] = [
  {
    id: 'ground',
    index: 0,
    label: 'الدور الأرضي',
    shortLabel: 'الأرضي',
    elevationY: 0,
    summary:
      'المدخل الرئيسي (جينا)، قاعات الترجمة الفورية (الإنجليزية والفرنسية)، المكتبة، قاعة المؤتمرات، والحمامات'
  },
  {
    id: 'first',
    index: 1,
    label: 'الدور الأول علوي',
    shortLabel: 'الأول علوي',
    elevationY: 4.2,
    summary:
      'مدرج د. حسن يوسف (مادونا وملك)، مدرج د. عادل السعدني (شهد)، مكاتب د. عادل السعدني ود. محمد رشاد والمعيدين، مرسم الخرائط، التأمين والكانتين'
  },
  {
    id: 'second',
    index: 2,
    label: 'الدور الثاني علوي',
    shortLabel: 'الثاني علوي',
    elevationY: 8.4,
    summary:
      'مكتب أ.د/ عميد الكلية (أ.د. محمد الضبع)، قسم اللغة الصينية، مجلس الكلية، قسم التاريخ، الاستحقاقات، القياس والتقويم، التحول الرقمي والدعم الأكاديمي'
  },
  {
    id: 'third',
    index: 3,
    label: 'الدور الثالث علوي',
    shortLabel: 'الثالث علوي',
    elevationY: 12.6,
    summary:
      'مكاتب وكلاء الكلية، مكتب أمين الكلية، الكنترولات، المكاتب الإدارية المساعدة، وقسم اللغة الفرنسية'
  }
];

export const CATEGORY_LABELS: Record<RoomCategory, string> = {
  entrance: 'مدخل واستقبال',
  auditorium: 'مدرج كبير',
  hall: 'قاعة محاضرات',
  administration: 'إدارة ومكاتب',
  department: 'قسم أكاديمي',
  facility: 'مرافق عامة'
};

export const INDOOR_ROOMS: IndoorRoom[] = [
  // ==================== 1. GROUND FLOOR (y = 0) — الدور الأرضي ====================
  {
    id: 'entrance-main',
    code: 'G-00',
    name: 'المدخل الرئيسي وبهو المدخل',
    floorId: 'ground',
    wing: 'core',
    zone: 'front-stairs',
    category: 'entrance',
    position: [0, 0.8, 9.2],
    nodeId: 'n-g-lobby-s',
    characterName: 'جينا',
    description:
      'البوابة الرئيسية لمبنى ب وبهو الاستقبال المركزي المؤدي إلى البوابتين اليسرى واليمنى والمكتبة (بإرشاد جينا).',
    hours: '08:00 ص – 06:00 م'
  },
  {
    id: 'wc-ground',
    code: 'G-WC',
    name: 'الحمامات (في الوش)',
    floorId: 'ground',
    wing: 'core',
    zone: 'back-stairs',
    category: 'facility',
    position: [0, 0.8, -8.2],
    nodeId: 'n-g-lobby-n',
    description: 'مجموعة دورات المياه بالدور الأرضي في مواجهة المدخل الرئيسي بنهاية البهو.'
  },
  {
    id: 'ground-office-nw',
    code: 'G-LN',
    name: 'مكتب شمال الغربي (بجوار بوابة يسار)',
    floorId: 'ground',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [-7.6, 0.8, -8.2],
    nodeId: 'n-g-w-back',
    description: 'المكتب الإداري بالجهة الشمالية الغربية قريباً من بوابة قاعات الترجمة الفورية.'
  },
  {
    id: 'ground-office-sw',
    code: 'G-LS',
    name: 'مكتب يمين الغربي (شؤون الطلاب والاستقبال)',
    floorId: 'ground',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [-7.6, 0.8, 8.2],
    nodeId: 'n-g-w-front',
    description: 'مكتب الاستقبال وخدمات الطلاب في الجناح الأمامي الغربي بجوار البهو الرئيسي.',
    hours: '09:00 ص – 02:30 م'
  },
  {
    id: 'trans-english',
    code: 'G-EN',
    name: 'قاعات الترجمة الفورية — اللغة الإنجليزية (بجوار السلم)',
    floorId: 'ground',
    wing: 'west',
    zone: 'wing',
    category: 'department',
    position: [-23.5, 0.8, -3.4],
    nodeId: 'n-g-west-trans',
    capacity: 45,
    description:
      'قاعات ومعامل الترجمة الفورية لقسم اللغة الإنجليزية بالجناح الغربي بالدور الأرضي بجوار السلم الشمالي.'
  },
  {
    id: 'trans-french',
    code: 'G-FR',
    name: 'قاعات الترجمة الفورية — اللغة الفرنسية (بجوار السلم)',
    floorId: 'ground',
    wing: 'west',
    zone: 'wing',
    category: 'department',
    position: [-23.5, 0.8, 3.4],
    nodeId: 'n-g-west-trans',
    capacity: 45,
    description:
      'قاعات ومعامل الترجمة الفورية لقسم اللغة الفرنسية بالجناح الغربي بالدور الأرضي بجوار السلم الشمالي.'
  },
  {
    id: 'ground-office-ne',
    code: 'G-RN',
    name: 'مكتب شمال الشرقي (بوابة يمين)',
    floorId: 'ground',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [4.8, 0.8, -8.2],
    nodeId: 'n-g-e-back',
    description: 'المكتب الإداري الشمالي بجوار بوابة اليمين وقاعة المؤتمرات.'
  },
  {
    id: 'conference-hall-g',
    code: 'G-CONF',
    name: 'قاعة المؤتمرات',
    floorId: 'ground',
    wing: 'core',
    zone: 'back-stairs',
    category: 'hall',
    position: [10.0, 0.8, -8.2],
    nodeId: 'n-g-e-back',
    capacity: 110,
    description: 'قاعة المؤتمرات والندوات بالدور الأرضي في الجناح الشرقي الداخلي خلف السلم.'
  },
  {
    id: 'ground-office-se',
    code: 'G-RS',
    name: 'مكتب يمين الشرقي (رعاية الشباب)',
    floorId: 'ground',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [8.2, 0.8, 8.2],
    nodeId: 'n-g-e-front',
    description: 'مكتب الأنشطة الطلابية ورعاية الشباب بالجهة الأمامية الشرقية أمام السلم.',
    hours: '09:00 ص – 02:30 م'
  },
  {
    id: 'faculty-library',
    code: 'G-LIB',
    name: 'المكتبة (في وش البوابة)',
    floorId: 'ground',
    wing: 'east',
    zone: 'wing',
    category: 'facility',
    position: [24.0, 0.8, 0],
    nodeId: 'n-g-east-lib',
    capacity: 80,
    description: 'المكتبة المركزية وقاعة الاطلاع الرئيسية بالجناح الشرقي للدور الأرضي في مواجهة البوابة اليمنى.',
    hours: '09:00 ص – 04:00 م'
  },

  // ==================== 2. FIRST FLOOR (y = 4.2) — الدور الأول علوي ====================
  {
    id: 'auditorium-west',
    code: '1-A2',
    name: 'مدرج دكتور حسن يوسف (الجيوماتكس والذكاء الاصطناعي)',
    floorId: 'first',
    wing: 'west',
    zone: 'wing',
    category: 'auditorium',
    position: [-24.5, 5.2, 0],
    nodeId: 'n-1-west-aud',
    capacity: 240,
    characterName: 'مادونا وملك',
    description:
      'مدرج دكتور حسن يوسف (الجيوماتكس والذكاء الاصطناعي) بالجناح الغربي بجوار سلم شمال — بإرشاد مادونا وملك.'
  },
  {
    id: 'wc-female-1',
    code: '1-WC2',
    name: 'حمامات بنات',
    floorId: 'first',
    wing: 'core',
    zone: 'back-stairs',
    category: 'facility',
    position: [-9.2, 5.0, -8.2],
    nodeId: 'n-1-wc-w',
    description: 'دورات مياه الطالبات بالدور الأول علوي بالجانب الشمالي بجوار سلم شمال.'
  },
  {
    id: 'wc-male-1',
    code: '1-WC1',
    name: 'حمامات أولاد',
    floorId: 'first',
    wing: 'core',
    zone: 'back-stairs',
    category: 'facility',
    position: [-4.6, 5.0, -8.2],
    nodeId: 'n-1-wc-m',
    description: 'دورات مياه الطلاب بالدور الأول علوي بالجانب الشمالي بجوار حمامات البنات ومرسم الخرائط.'
  },
  {
    id: 'cartography-lab',
    code: '1-MAP',
    name: 'مرسم الخرائط',
    floorId: 'first',
    wing: 'core',
    zone: 'back-stairs',
    category: 'hall',
    position: [0.4, 5.0, -8.2],
    nodeId: 'n-1-map-lab',
    capacity: 40,
    description: 'مرسم الخرائط والتمثيل المساحي لطلاب الجغرافيا والجيوماتكس بالدور الأول علوي.'
  },
  {
    id: 'insurance-office',
    code: '1-INS',
    name: 'مكتب التأمين',
    floorId: 'first',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [-8.2, 5.0, 7.8],
    nodeId: 'n-1-w-front',
    description: 'مكتب التأمين الصحي والخدمات الطبية بالدور الأول علوي أسفل حمامات الطالبات.'
  },
  {
    id: 'canteen-first',
    code: '1-CAN',
    name: 'الكانتين (بجوار الطرقة)',
    floorId: 'first',
    wing: 'core',
    zone: 'front-stairs',
    category: 'facility',
    position: [4.2, 5.0, 7.8],
    nodeId: 'n-1-canteen',
    description: 'كانتين واستراحة الدور الأول علوي بجوار طرقة الدور وممر الجناح الشرقي.'
  },
  {
    id: 'auditorium-east',
    code: '1-A1',
    name: 'مدرج د عادل السعدني (المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد)',
    floorId: 'first',
    wing: 'east',
    zone: 'wing',
    category: 'auditorium',
    position: [24.5, 5.2, -1.8],
    nodeId: 'n-1-east-aud',
    capacity: 240,
    characterName: 'شهد',
    description:
      'مدرج د عادل السعدني (المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد) بالجناح الشرقي — بإرشاد شهد.'
  },
  {
    id: 'ta-office-1',
    code: '1-TA',
    name: 'مكتب المعيدين (بجوار مدرج د. عادل السعدني)',
    floorId: 'first',
    wing: 'east',
    zone: 'wing',
    category: 'administration',
    position: [16.5, 5.0, 5.8],
    nodeId: 'n-1-east-offices',
    description:
      'مكتب الهيئة المعاونة والمعيدين لقسم الجغرافيا ونظم المعلومات الجغرافية بجوار مدرج د عادل السعدني.'
  },
  {
    id: 'dr-adel-office',
    code: '1-AD',
    name: 'مكتب د. عادل السعدني',
    floorId: 'first',
    wing: 'east',
    zone: 'wing',
    category: 'administration',
    position: [22.2, 5.0, 5.8],
    nodeId: 'n-1-east-offices',
    characterName: 'د. عادل السعدني',
    markerGender: 'male',
    description:
      'مكتب الأستاذ الدكتور عادل السعدني — أستاذ المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد، بجوار مدرج د. عادل السعدني.',
    hours: '09:30 ص – 02:30 م'
  },
  {
    id: 'dr-rashad-office',
    code: '1-MR',
    name: 'مكتب د. محمد رشاد',
    floorId: 'first',
    wing: 'east',
    zone: 'wing',
    category: 'administration',
    position: [28.0, 5.0, 5.8],
    nodeId: 'n-1-east-offices',
    characterName: 'د. محمد رشاد',
    markerGender: 'male',
    description:
      'مكتب الدكتور محمد رشاد — بقسم الجغرافيا ونظم المعلومات الجغرافية، بجوار مكتب د. عادل السعدني ومدرج د. عادل السعدني.',
    hours: '09:30 ص – 02:30 م'
  },

  // ==================== 3. SECOND FLOOR (y = 8.4) — الدور الثاني علوي ====================
  {
    id: 'council-hall',
    code: '2-01',
    name: 'مجلس الكلية',
    floorId: 'second',
    wing: 'core',
    zone: 'back-stairs',
    category: 'hall',
    position: [-9.2, 9.2, -8.2],
    nodeId: 'n-2-w-back',
    capacity: 40,
    description: 'قاعة اجتماعات مجلس كلية الآداب والعلوم الإنسانية بالجناح الشمالي الغربي بالدور الثاني علوي.'
  },
  {
    id: 'dept-history',
    code: '2-02',
    name: 'أعضاء هيئة التدريس - قسم التاريخ',
    floorId: 'second',
    wing: 'core',
    zone: 'front-stairs',
    category: 'department',
    position: [-9.2, 9.2, 8.2],
    nodeId: 'n-2-w-front',
    description: 'مكاتب السادة أعضاء هيئة التدريس بقسم التاريخ والحضارة بالجناح الغربي للدور الثاني علوي.'
  },
  {
    id: 'entitlements-dept',
    code: '2-03',
    name: 'قسم الاستحقاقات',
    floorId: 'second',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [-5.4, 9.2, -8.2],
    nodeId: 'n-2-w-back',
    description: 'إدارة وقسم الاستحقاقات المالية بالدور الثاني علوي بجوار مجلس الكلية.'
  },
  {
    id: 'measurement-eval',
    code: '2-04',
    name: 'القياس والتقويم',
    floorId: 'second',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [-5.4, 9.2, 8.2],
    nodeId: 'n-2-w-front',
    description: 'وحدة القياس والتقويم وبنوك الأسئلة بالدور الثاني علوي بجوار قسم التاريخ.'
  },
  {
    id: 'dean-office',
    code: '2-DEAN',
    name: 'مكتب أ.د/ عميد الكلية (أ.د. محمد الضبع)',
    floorId: 'second',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [5.4, 9.2, -8.2],
    nodeId: 'n-2-e-back',
    characterName: 'أ.د. محمد الضبع',
    markerGender: 'male',
    description:
      'مكتب الأستاذ الدكتور عميد كلية الآداب والعلوم الإنسانية (أ.د. محمد الضبع) وسكرتارية العميد بالدور الثاني علوي.',
    hours: '09:00 ص – 03:00 م'
  },
  {
    id: 'digital-transform',
    code: '2-05',
    name: 'التحول الرقمي',
    floorId: 'second',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [5.4, 9.2, 8.2],
    nodeId: 'n-2-e-front',
    description: 'وحدة التحول الرقمي والخدمات الإلكترونية بالدور الثاني علوي أسفل مكتب عميد الكلية.'
  },
  {
    id: 'academic-support',
    code: '2-06',
    name: 'الدعم الأكاديمي',
    floorId: 'second',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [9.2, 9.2, -8.2],
    nodeId: 'n-2-e-back',
    description: 'وحدة الدعم الأكاديمي والإرشاد الطلابي بالدور الثاني علوي بجوار مكتب عميد الكلية.'
  },
  {
    id: 'dept-chinese',
    code: '2-CH',
    name: 'قسم اللغة الصينية',
    floorId: 'second',
    wing: 'core',
    zone: 'front-stairs',
    category: 'department',
    position: [9.2, 9.2, 8.2],
    nodeId: 'n-2-e-front',
    description: 'مقر قسم اللغة الصينية وآدابها بالدور الثاني علوي بالجناح الشرقي بجوار سلم يمين ومكتب العميد.'
  },

  // ==================== 4. THIRD FLOOR (y = 12.6) — الدور الثالث علوي ====================
  {
    id: 'vice-dean-postgrad',
    code: '3-01',
    name: 'وكيل الكلية للدراسات العليا والبحوث',
    floorId: 'third',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [-9.2, 13.4, -8.2],
    nodeId: 'n-3-w-back',
    description: 'مكتب أ.د. وكيل الكلية لشئون الدراسات العليا والبحوث بالدور الثالث علوي بجوار سلم يسار.'
  },
  {
    id: 'vice-dean-community',
    code: '3-02',
    name: 'وكيل الكلية للبيئة وخدمة المجتمع',
    floorId: 'third',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [-9.2, 13.4, 8.2],
    nodeId: 'n-3-w-front',
    description: 'مكتب أ.د. وكيل الكلية لشئون خدمة المجتمع وتنمية البيئة بالدور الثالث علوي.'
  },
  {
    id: 'admin-support-3',
    code: '3-03',
    name: 'مكاتب إدارية مساعدة',
    floorId: 'third',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [-4.8, 13.4, 8.2],
    nodeId: 'n-3-w-front',
    description: 'المكاتب الإدارية المساعدة لوحدات الوكلاء بالدور الثالث علوي بجوار البهو الغربي.'
  },
  {
    id: 'vice-dean-students',
    code: '3-04',
    name: 'وكيل الكلية لشئون التعليم والطلاب',
    floorId: 'third',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [5.4, 13.4, -8.2],
    nodeId: 'n-3-e-back',
    description: 'مكتب أ.د. وكيل الكلية لشئون التعليم والطلاب بالدور الثالث علوي بالجناح الشرقي.'
  },
  {
    id: 'college-secretary',
    code: '3-05',
    name: 'مكتب أمين الكلية',
    floorId: 'third',
    wing: 'core',
    zone: 'front-stairs',
    category: 'administration',
    position: [5.4, 13.4, 8.2],
    nodeId: 'n-3-e-front',
    description: 'مكتب أمين كلية الآداب والعلوم الإنسانية بالدور الثالث علوي أسفل مكتب وكيل شئون التعليم والطلاب.'
  },
  {
    id: 'controls-unit',
    code: '3-06',
    name: 'الكنترولات',
    floorId: 'third',
    wing: 'core',
    zone: 'back-stairs',
    category: 'administration',
    position: [9.2, 13.4, -8.2],
    nodeId: 'n-3-e-back',
    description: 'وحدة الكنترولات ورصد النتائج بالدور الثالث علوي بجوار سلم يمين.'
  },
  {
    id: 'dept-french-3',
    code: '3-FR',
    name: 'قسم اللغة الفرنسية',
    floorId: 'third',
    wing: 'core',
    zone: 'front-stairs',
    category: 'department',
    position: [9.2, 13.4, 8.2],
    nodeId: 'n-3-e-front',
    description: 'مكاتب أعضاء هيئة التدريس وأمانة قسم اللغة الفرنسية بالدور الثالث علوي بجوار سلم يمين.'
  }
];

/**
 * Resolves a realistic interior photograph / panoramic scene or faculty portrait for any room.
 */
export function getRoomVisualMedia(room: IndoorRoom): RoomVisualMedia {
  if (room.id === 'dr-adel-office') {
    return {
      primaryUrl: '/assets/aistudio/image_13f9e7b6.png',
      secondaryUrl: '/src/assets/images/dean_chinese_office_1795356897329.jpg',
      title: 'أ.د. عادل السعدني — مكتب د. عادل السعدني (1-AD)',
      subtitle: 'بجوار مدرج د. عادل السعدني · المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد',
      panoramaHint: 'اسحب أفقياً لاستعراض المكتب من الداخل بزاوية 360°',
      defaultTab: 'photo',
      isPortrait: true,
      primaryLabel: 'صورة د. عادل السعدني',
      secondaryLabel: 'جولة داخل المكتب'
    };
  }

  if (room.id === 'dr-rashad-office') {
    return {
      primaryUrl: '/assets/aistudio/image_9a8263c5.png',
      secondaryUrl: '/src/assets/images/dean_chinese_office_1795356897329.jpg',
      title: 'د. محمد رشاد — مكتب د. محمد رشاد (1-MR)',
      subtitle: 'بجوار مكتب د. عادل السعدني ومدرج د. عادل السعدني · الدور الأول علوي',
      panoramaHint: 'اسحب أفقياً لاستعراض المكتب من الداخل بزاوية 360°',
      defaultTab: 'photo',
      isPortrait: true,
      primaryLabel: 'صورة د. محمد رشاد',
      secondaryLabel: 'جولة داخل المكتب'
    };
  }

  if (room.id === 'dean-office') {
    return {
      primaryUrl: '/assets/aistudio/image_64417625.png',
      secondaryUrl: '/src/assets/images/dean_chinese_office_1795356897329.jpg',
      title: 'أ.د. محمد الضبع — مكتب عميد الكلية (2-DEAN)',
      subtitle: 'عميد كلية الآداب والعلوم الإنسانية · الدور الثاني علوي بجوار التحول الرقمي وقسم اللغة الصينية',
      panoramaHint: 'اسحب أفقياً لاستعراض مكتب العميد بزاوية 360°',
      defaultTab: 'photo',
      isPortrait: true,
      primaryLabel: 'صورة عميد الكلية',
      secondaryLabel: 'جولة داخل المكتب'
    };
  }

  if (room.id === 'auditorium-east') {
    return {
      primaryUrl: '/src/assets/images/auditorium_east_gis_1795356894139.jpg',
      secondaryUrl: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.22.38_PM_b717923f.jpeg',
      title: 'مدرج د عادل السعدني — المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد',
      subtitle: 'بإرشاد شهد · الجناح الشرقي (240 مقعداً مدرجاً + شاشة خرائط ونظم GIS)',
      panoramaHint: 'اسحب أفقياً ورأسياً لاستعراض المدرج بزاوية بانورامية 360°'
    };
  }

  if (room.id === 'auditorium-west') {
    return {
      primaryUrl: '/src/assets/images/auditorium_west_ai_1795356896670.jpg',
      secondaryUrl: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.22.38_PM_b717923f.jpeg',
      title: 'مدرج دكتور حسن يوسف — الجيوماتكس والذكاء الاصطناعي',
      subtitle: 'بإرشاد مادونا وملك · الجناح الغربي (240 مقعداً + تجهيزات الجيوماتكس والذكاء الاصطناعي)',
      panoramaHint: 'اسحب للتجول البانورامي داخل المدرج الغربي'
    };
  }

  if (room.id === 'entrance-main') {
    return {
      primaryUrl: '/src/assets/images/entrance_lobby_interior_1795356896248.jpg',
      secondaryUrl: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.22.38_PM_b717923f.jpeg',
      title: 'المدخل الرئيسي والبهو — مبنى ب',
      subtitle: 'بإرشاد جينا عند البوابة · البوابة الزجاجية والسلالم المزدوجة الصاعدة للأدوار',
      panoramaHint: 'استعرض البهو الرئيسي أو بدّل للصورة الواقعية للواجهة من الحرم'
    };
  }

  if (
    room.id === 'dept-chinese' ||
    room.id === 'controls-unit' ||
    room.category === 'administration' ||
    room.category === 'department'
  ) {
    return {
      primaryUrl: '/src/assets/images/dean_chinese_office_1795356897329.jpg',
      title: room.name,
      subtitle: 'إطلالة داخلية لمكاتب القيادات والأقسام الأكاديمية والوحدات الإدارية بمبنى ب',
      panoramaHint: 'اسحب لتحريك الزاوية البانورامية داخل المكتب والقسم'
    };
  }

  return {
    primaryUrl: '/src/assets/images/library_seminar_hall_1795356896338.jpg',
    title: room.name,
    subtitle: 'المكتبة المركزية وقاعات المحاضرات والترجمة الفورية بمبنى ب',
    panoramaHint: 'اسحب لتحريك الزاوية البانورامية داخل القاعة'
  };
}

// Indoor navigation graph matching orthogonal corridors & real stair/elevator cores
export const NAV_NODES: NavNode[] = [
  // Ground Floor (y = 0.6)
  { id: 'n-g-lobby-s', floorId: 'ground', position: [0, 0.6, 9.2], label: 'المدخل الرئيسي (جينا)', kind: 'entrance' },
  { id: 'n-g-south-corr', floorId: 'ground', position: [0, 0.6, 5.4], label: 'الممر الأمامي (الأرضي)', kind: 'corridor' },
  { id: 'n-g-center', floorId: 'ground', position: [0, 0.6, 0], label: 'البهو المركزي (الأرضي)', kind: 'corridor' },
  { id: 'n-g-lobby-n', floorId: 'ground', position: [0, 0.6, -5.4], label: 'الممر الخلفي (الحمامات في الوش)', kind: 'corridor' },
  { id: 'n-g-w-front', floorId: 'ground', position: [-7.6, 0.6, 5.4], label: 'ممر مكتب يمين الغربي (الأرضي)', kind: 'room' },
  { id: 'n-g-w-back', floorId: 'ground', position: [-7.6, 0.6, -5.4], label: 'ممر مكتب شمال الغربي (الأرضي)', kind: 'room' },
  { id: 'n-g-e-front', floorId: 'ground', position: [8.2, 0.6, 5.4], label: 'ممر مكتب يمين الشرقي (الأرضي)', kind: 'room' },
  { id: 'n-g-e-back', floorId: 'ground', position: [7.4, 0.6, -5.4], label: 'ممر قاعة المؤتمرات ومكتب شمال الشرقي', kind: 'room' },
  { id: 'n-g-stair-w', floorId: 'ground', position: [-5.8, 0.6, 0], label: 'سلم شمال (الأرضي)', kind: 'stair' },
  { id: 'n-g-stair-e', floorId: 'ground', position: [5.8, 0.6, 0], label: 'سلم يمين (الأرضي)', kind: 'stair' },
  { id: 'n-g-elev', floorId: 'ground', position: [-1.8, 0.6, -4.2], label: 'المصعد (الأرضي)', kind: 'elevator' },
  {
    id: 'n-g-west-trans',
    floorId: 'ground',
    position: [-19.5, 0.6, 0],
    label: 'جناح قاعات الترجمة الفورية (الإنجليزية والفرنسية)',
    kind: 'room'
  },
  {
    id: 'n-g-east-lib',
    floorId: 'ground',
    position: [20.5, 0.6, 0],
    label: 'المكتبة (في وش البوابة)',
    kind: 'room'
  },

  // First Floor (y = 4.8) — الدور الأول علوي
  { id: 'n-1-center', floorId: 'first', position: [0, 4.8, 0], label: 'البهو المركزي (الأول علوي)', kind: 'corridor' },
  { id: 'n-1-south-corr', floorId: 'first', position: [0, 4.8, 5.4], label: 'طرقة الدور الأول علوي', kind: 'corridor' },
  { id: 'n-1-w-front', floorId: 'first', position: [-8.2, 4.8, 5.4], label: 'ممر مكتب التأمين', kind: 'room' },
  { id: 'n-1-canteen', floorId: 'first', position: [4.2, 4.8, 5.4], label: 'ممر الكانتين', kind: 'room' },
  { id: 'n-1-north-corr', floorId: 'first', position: [0, 4.8, -5.4], label: 'الممر الشمالي (الأول علوي)', kind: 'corridor' },
  { id: 'n-1-wc-w', floorId: 'first', position: [-9.2, 4.8, -5.4], label: 'حمامات بنات', kind: 'room' },
  { id: 'n-1-wc-m', floorId: 'first', position: [-4.6, 4.8, -5.4], label: 'حمامات أولاد', kind: 'room' },
  { id: 'n-1-map-lab', floorId: 'first', position: [0.4, 4.8, -5.4], label: 'مرسم الخرائط', kind: 'room' },
  { id: 'n-1-stair-w', floorId: 'first', position: [-5.8, 4.8, 0], label: 'سلم شمال (الأول علوي)', kind: 'stair' },
  { id: 'n-1-stair-e', floorId: 'first', position: [5.8, 4.8, 0], label: 'سلم يمين (الأول علوي)', kind: 'stair' },
  { id: 'n-1-elev', floorId: 'first', position: [-1.8, 4.8, -4.2], label: 'المصعد (الأول علوي)', kind: 'elevator' },
  {
    id: 'n-1-east-wing-entry',
    floorId: 'first',
    position: [13.5, 4.8, 0],
    label: 'مدخل جناح مدرج د. عادل السعدني',
    kind: 'corridor'
  },
  {
    id: 'n-1-east-aud',
    floorId: 'first',
    position: [23.5, 5.2, -1.5],
    label: 'مدرج د عادل السعدني (المساحة ونظم المعلومات الجغرافية والاستشعار عن بعد)',
    kind: 'room'
  },
  {
    id: 'n-1-east-offices',
    floorId: 'first',
    position: [21.5, 4.8, 5.4],
    label: 'صف مكاتب د. عادل السعدني ود. محمد رشاد والمعيدين',
    kind: 'room'
  },
  {
    id: 'n-1-west-wing-entry',
    floorId: 'first',
    position: [-13.5, 4.8, 0],
    label: 'بهو مدرج دكتور حسن يوسف',
    kind: 'corridor'
  },
  {
    id: 'n-1-west-aud',
    floorId: 'first',
    position: [-24.0, 5.4, 0],
    label: 'مدرج دكتور حسن يوسف (الجيوماتكس والذكاء الاصطناعي)',
    kind: 'room'
  },

  // Second Floor (y = 9.0) — الدور الثاني علوي
  { id: 'n-2-center', floorId: 'second', position: [0, 9.0, 0], label: 'بهو وممرات الدور الثاني علوي', kind: 'corridor' },
  { id: 'n-2-south-c', floorId: 'second', position: [0, 9.0, 5.4], label: 'الممر الأمامي (الثاني علوي)', kind: 'corridor' },
  { id: 'n-2-north-c', floorId: 'second', position: [0, 9.0, -5.4], label: 'الممر الشمالي (الثاني علوي)', kind: 'corridor' },
  { id: 'n-2-w-front', floorId: 'second', position: [-7.6, 9.0, 5.4], label: 'ممر قسم التاريخ والقياس والتقويم', kind: 'room' },
  { id: 'n-2-e-front', floorId: 'second', position: [7.6, 9.0, 5.4], label: 'ممر التحول الرقمي وقسم اللغة الصينية', kind: 'room' },
  { id: 'n-2-w-back', floorId: 'second', position: [-7.6, 9.0, -5.4], label: 'ممر مجلس الكلية وقسم الاستحقاقات', kind: 'room' },
  { id: 'n-2-e-back', floorId: 'second', position: [7.6, 9.0, -5.4], label: 'ممر مكتب أ.د/ عميد الكلية والدعم الأكاديمي', kind: 'room' },
  { id: 'n-2-stair-w', floorId: 'second', position: [-5.8, 9.0, 0], label: 'سلم يسار (الثاني علوي)', kind: 'stair' },
  { id: 'n-2-stair-e', floorId: 'second', position: [5.8, 9.0, 0], label: 'سلم يمين (الثاني علوي)', kind: 'stair' },
  { id: 'n-2-elev', floorId: 'second', position: [-1.8, 9.0, -4.2], label: 'المصعد (الثاني علوي)', kind: 'elevator' },

  // Third Floor (y = 13.2) — الدور الثالث علوي
  { id: 'n-3-center', floorId: 'third', position: [0, 13.2, 0], label: 'بهو وممرات الدور الثالث علوي', kind: 'corridor' },
  { id: 'n-3-south-c', floorId: 'third', position: [0, 13.2, 5.4], label: 'الممر الأمامي (الثالث علوي)', kind: 'corridor' },
  { id: 'n-3-north-c', floorId: 'third', position: [0, 13.2, -5.4], label: 'الممر الشمالي (الثالث علوي)', kind: 'corridor' },
  { id: 'n-3-w-front', floorId: 'third', position: [-7.6, 13.2, 5.4], label: 'ممر وكيل البيئة والمكاتب المساعدة', kind: 'room' },
  { id: 'n-3-e-front', floorId: 'third', position: [7.6, 13.2, 5.4], label: 'ممر مكتب أمين الكلية وقسم اللغة الفرنسية', kind: 'room' },
  { id: 'n-3-w-back', floorId: 'third', position: [-9.2, 13.2, -5.4], label: 'ممر وكيل الدراسات العليا والبحوث', kind: 'room' },
  { id: 'n-3-e-back', floorId: 'third', position: [7.6, 13.2, -5.4], label: 'ممر وكيل التعليم والطلاب والكنترولات', kind: 'room' },
  { id: 'n-3-stair-w', floorId: 'third', position: [-5.8, 13.2, 0], label: 'سلم يسار (الثالث علوي)', kind: 'stair' },
  { id: 'n-3-stair-e', floorId: 'third', position: [5.8, 13.2, 0], label: 'سلم يمين (الثالث علوي)', kind: 'stair' },
  { id: 'n-3-elev', floorId: 'third', position: [-1.8, 13.2, -4.2], label: 'المصعد (الثالث علوي)', kind: 'elevator' }
];

export const NAV_EDGES: NavEdge[] = [
  // Ground floor horizontal
  { from: 'n-g-lobby-s', to: 'n-g-south-corr', kind: 'walk' },
  { from: 'n-g-south-corr', to: 'n-g-center', kind: 'walk' },
  { from: 'n-g-south-corr', to: 'n-g-w-front', kind: 'walk' },
  { from: 'n-g-south-corr', to: 'n-g-e-front', kind: 'walk' },
  { from: 'n-g-center', to: 'n-g-stair-w', kind: 'walk' },
  { from: 'n-g-center', to: 'n-g-stair-e', kind: 'walk' },
  { from: 'n-g-center', to: 'n-g-lobby-n', kind: 'walk' },
  { from: 'n-g-lobby-n', to: 'n-g-elev', kind: 'walk' },
  { from: 'n-g-lobby-n', to: 'n-g-w-back', kind: 'walk' },
  { from: 'n-g-lobby-n', to: 'n-g-e-back', kind: 'walk' },
  { from: 'n-g-stair-w', to: 'n-g-w-front', kind: 'walk' },
  { from: 'n-g-stair-w', to: 'n-g-w-back', kind: 'walk' },
  { from: 'n-g-stair-w', to: 'n-g-west-trans', kind: 'walk' },
  { from: 'n-g-stair-e', to: 'n-g-e-front', kind: 'walk' },
  { from: 'n-g-stair-e', to: 'n-g-e-back', kind: 'walk' },
  { from: 'n-g-stair-e', to: 'n-g-east-lib', kind: 'walk' },

  // First floor horizontal
  { from: 'n-1-center', to: 'n-1-stair-w', kind: 'walk' },
  { from: 'n-1-center', to: 'n-1-stair-e', kind: 'walk' },
  { from: 'n-1-center', to: 'n-1-south-corr', kind: 'walk' },
  { from: 'n-1-center', to: 'n-1-north-corr', kind: 'walk' },
  { from: 'n-1-center', to: 'n-1-elev', kind: 'walk' },
  { from: 'n-1-south-corr', to: 'n-1-w-front', kind: 'walk' },
  { from: 'n-1-south-corr', to: 'n-1-canteen', kind: 'walk' },
  { from: 'n-1-stair-w', to: 'n-1-w-front', kind: 'walk' },
  { from: 'n-1-stair-e', to: 'n-1-canteen', kind: 'walk' },
  { from: 'n-1-north-corr', to: 'n-1-elev', kind: 'walk' },
  { from: 'n-1-north-corr', to: 'n-1-wc-m', kind: 'walk' },
  { from: 'n-1-north-corr', to: 'n-1-map-lab', kind: 'walk' },
  { from: 'n-1-wc-m', to: 'n-1-wc-w', kind: 'walk' },
  { from: 'n-1-stair-w', to: 'n-1-wc-w', kind: 'walk' },
  { from: 'n-1-stair-e', to: 'n-1-map-lab', kind: 'walk' },
  { from: 'n-1-stair-e', to: 'n-1-east-wing-entry', kind: 'walk' },
  { from: 'n-1-east-wing-entry', to: 'n-1-east-aud', kind: 'walk' },
  { from: 'n-1-east-wing-entry', to: 'n-1-east-offices', kind: 'walk' },
  { from: 'n-1-canteen', to: 'n-1-east-offices', kind: 'walk' },
  { from: 'n-1-stair-w', to: 'n-1-west-wing-entry', kind: 'walk' },
  { from: 'n-1-west-wing-entry', to: 'n-1-west-aud', kind: 'walk' },

  // Second floor horizontal
  { from: 'n-2-center', to: 'n-2-stair-w', kind: 'walk' },
  { from: 'n-2-center', to: 'n-2-stair-e', kind: 'walk' },
  { from: 'n-2-center', to: 'n-2-south-c', kind: 'walk' },
  { from: 'n-2-center', to: 'n-2-north-c', kind: 'walk' },
  { from: 'n-2-north-c', to: 'n-2-elev', kind: 'walk' },
  { from: 'n-2-south-c', to: 'n-2-w-front', kind: 'walk' },
  { from: 'n-2-south-c', to: 'n-2-e-front', kind: 'walk' },
  { from: 'n-2-stair-w', to: 'n-2-w-front', kind: 'walk' },
  { from: 'n-2-stair-w', to: 'n-2-w-back', kind: 'walk' },
  { from: 'n-2-stair-e', to: 'n-2-e-front', kind: 'walk' },
  { from: 'n-2-stair-e', to: 'n-2-e-back', kind: 'walk' },
  { from: 'n-2-north-c', to: 'n-2-w-back', kind: 'walk' },
  { from: 'n-2-north-c', to: 'n-2-e-back', kind: 'walk' },

  // Third floor horizontal
  { from: 'n-3-center', to: 'n-3-stair-w', kind: 'walk' },
  { from: 'n-3-center', to: 'n-3-stair-e', kind: 'walk' },
  { from: 'n-3-center', to: 'n-3-south-c', kind: 'walk' },
  { from: 'n-3-center', to: 'n-3-north-c', kind: 'walk' },
  { from: 'n-3-north-c', to: 'n-3-elev', kind: 'walk' },
  { from: 'n-3-south-c', to: 'n-3-w-front', kind: 'walk' },
  { from: 'n-3-south-c', to: 'n-3-e-front', kind: 'walk' },
  { from: 'n-3-stair-w', to: 'n-3-w-front', kind: 'walk' },
  { from: 'n-3-stair-w', to: 'n-3-w-back', kind: 'walk' },
  { from: 'n-3-stair-e', to: 'n-3-e-front', kind: 'walk' },
  { from: 'n-3-stair-e', to: 'n-3-e-back', kind: 'walk' },
  { from: 'n-3-north-c', to: 'n-3-w-back', kind: 'walk' },
  { from: 'n-3-north-c', to: 'n-3-e-back', kind: 'walk' },

  // Vertical connections: West Stairwell (سلم شمال / يسار)
  { from: 'n-g-stair-w', to: 'n-1-stair-w', kind: 'stair' },
  { from: 'n-1-stair-w', to: 'n-2-stair-w', kind: 'stair' },
  { from: 'n-2-stair-w', to: 'n-3-stair-w', kind: 'stair' },

  // Vertical connections: East Stairwell (سلم يمين)
  { from: 'n-g-stair-e', to: 'n-1-stair-e', kind: 'stair' },
  { from: 'n-1-stair-e', to: 'n-2-stair-e', kind: 'stair' },
  { from: 'n-2-stair-e', to: 'n-3-stair-e', kind: 'stair' },

  // Vertical connections: Elevator
  { from: 'n-g-elev', to: 'n-1-elev', kind: 'elevator' },
  { from: 'n-1-elev', to: 'n-2-elev', kind: 'elevator' },
  { from: 'n-2-elev', to: 'n-3-elev', kind: 'elevator' }
];
