import { useEffect, useState } from 'react';
import { X } from 'lucide-react';

interface ReferenceAsset {
  id: string;
  title: string;
  caption: string;
  src: string;
}

const REFERENCE_ASSETS: ReferenceAsset[] = [
  {
    id: 'updated-blueprint',
    title: 'المخطط التخطيطي المحدث (توزيع الأدوار الأربعة)',
    caption: 'توزيع القاعات والمدرجات والمكاتب عبر الأدوار الأربعة لمبنى ب (الأرضي، الأول علوي، الثاني علوي، الثالث علوي).',
    src: '/assets/aistudio/WhatsApp_Image_2026-11-24_at_6.32.53_PM_bb7b7a15.jpeg'
  },
  {
    id: 'exterior-photo',
    title: 'الواجهة الخارجية الحقيقية — مبنى ب',
    caption: 'صورة ميدانية توضح الواجهة الرملية والتفاصيل الطوبية الحمراء والكتل المعمارية المتدرجة.',
    src: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.22.38_PM_b717923f.jpeg'
  },
  {
    id: 'first-floor-cad',
    title: 'المسقط الأفقي للدور الأول (CAD)',
    caption: 'يوضح المدرجين الكبيرين بالاجنحة الجانبية وقاعة المؤتمرات ودورات المياه والسلالم المركزية.',
    src: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.10.45_PM__1__ff0beab0.jpeg'
  },
  {
    id: 'third-floor-cad',
    title: 'المسقط الأفقي للدور الثالث (CAD)',
    caption: 'يوضح القلب الثماني الأضلاع وصفوف مكاتب أعضاء هيئة التدريس والمناور العلوية للمدرجات.',
    src: '/assets/aistudio/image_144ecb38.png'
  },
  {
    id: 'section-1-1',
    title: 'القطاع الرأسي المعماري (قطاع ١-١)',
    caption: 'يوضح الارتفاعات البنائية (٤ أدوار في القلب الأوسط + مدرجات مائلة بالأجنحة وسلالم خارجية).',
    src: '/assets/aistudio/WhatsApp_Image_2026-11-22_at_2.10.45_PM__2__87e24b7b.jpeg'
  }
];

export function ReferenceGalleryModal({
  open,
  onClose
}: {
  open: boolean;
  onClose: () => void;
}) {
  const [selectedId, setSelectedId] = useState<string>(REFERENCE_ASSETS[0].id);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  if (!open) return null;

  const active = REFERENCE_ASSETS.find((a) => a.id === selectedId) ?? REFERENCE_ASSETS[0];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="المخططات الهندسية وصور المبنى المرجعية"
      dir="rtl"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/65 p-4 md:p-8"
    >
      <div className="flex max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden rounded-xl border border-stone-300 bg-[#FAF8F4] shadow-2xl">
        <div className="flex items-center justify-between border-b border-stone-200 px-5 py-3.5">
          <div>
            <h2 className="font-display text-base font-bold text-stone-900">
              المخططات الهندسية والصور المرجعية — مبنى ب
            </h2>
            <p className="text-xs text-stone-500">
              مقارنة النموذج ثلاثي الأبعاد بالرسومات المعمارية الأصلية (الإدارة الهندسية بجامعة قناة السويس)
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="إغلاق المخططات المرجعية"
            className="flex h-9 w-9 items-center justify-center rounded-lg border border-stone-200 bg-white text-stone-700 hover:bg-stone-100 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex flex-wrap gap-2 border-b border-stone-200 bg-[#F2EFE8] px-5 py-2.5">
          {REFERENCE_ASSETS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setSelectedId(item.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                item.id === active.id
                  ? 'bg-[#1C1917] text-[#F5F3EE]'
                  : 'bg-white text-stone-700 border border-stone-200 hover:bg-stone-100'
              }`}
            >
              {item.title}
            </button>
          ))}
        </div>

        <div className="flex-1 overflow-auto p-5 flex flex-col items-center justify-center bg-white">
          <img
            src={active.src}
            alt={active.title}
            referrerPolicy="no-referrer"
            className="max-h-[58vh] w-auto rounded-lg border border-stone-200 object-contain"
          />
          <p className="mt-3 text-center text-sm text-stone-600 max-w-2xl">{active.caption}</p>
        </div>
      </div>
    </div>
  );
}
