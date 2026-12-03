import { GameCharacter, GameData, ValidationIssue, ValidationResult } from '../types';

function validateCharacterSection(
  charId: string,
  charName: string,
  charData: any,
  definedImages: Set<string>,
  definedMusic: Set<string>,
  issues: ValidationIssue[],
  prefixLabel: string
) {
  const cards = charData?.cards;
  if (!cards || typeof cards !== 'object' || Object.keys(cards).length === 0) {
    issues.push({
      id: `cards-empty-${charId}`,
      type: 'error',
      category: 'cards',
      characterId: charId,
      title: `هیچ کارتی برای شخصیت «${charName}» یافت نشد`,
      message: `شخصیت "${charId}" باید حداقل دارای یک کارت داستانی در بخش cards باشد.`,
    });
    return;
  }

  const cardKeys = new Set<string>(Object.keys(cards));
  const referencedGotos = new Set<string>();

  if (!charData.start || typeof charData.start !== 'string') {
    issues.push({
      id: `start-missing-${charId}`,
      type: 'error',
      category: 'cards',
      characterId: charId,
      title: `کارت شروع برای «${charName}» مشخص نشده است`,
      message: `فیلد start شخصیت "${charId}" باید شناسه اولین کارت باشد.`,
    });
  } else if (!cardKeys.has(charData.start)) {
    issues.push({
      id: `start-invalid-${charId}`,
      type: 'error',
      category: 'cards',
      characterId: charId,
      title: `کارت شروع "${charData.start}" در «${charName}» وجود ندارد`,
      message: `کلید شروع "${charData.start}" در کارت‌های شخصیت "${charId}" پیدا نشد.`,
    });
  } else {
    referencedGotos.add(charData.start);
  }

  for (const [cardId, card] of Object.entries<any>(cards)) {
    if (!card || typeof card !== 'object') {
      issues.push({
        id: `card-corrupted-${charId}-${cardId}`,
        type: 'error',
        category: 'cards',
        characterId: charId,
        cardId,
        title: `${prefixLabel}کارت "${cardId}" مخدوش است`,
        message: 'محتوای کارت باید یک آبجکت معتبر باشد.',
      });
      continue;
    }

    if (!card.title || typeof card.title !== 'string') {
      issues.push({
        id: `card-title-${charId}-${cardId}`,
        type: 'warning',
        category: 'cards',
        characterId: charId,
        cardId,
        title: `${prefixLabel}عنوان کارت "${cardId}" خالی است`,
        message: 'پیشنهاد می‌شود برای هر کارت عنوان مشخصی درج کنید.',
      });
    }

    if (!card.text || typeof card.text !== 'string') {
      issues.push({
        id: `card-text-${charId}-${cardId}`,
        type: 'warning',
        category: 'cards',
        characterId: charId,
        cardId,
        title: `${prefixLabel}متن داستان کارت "${cardId}" خالی است`,
        message: 'متن کارت برای بازیکن در بازی نمایش داده خواهد شد.',
      });
    }

    if (card.image && !definedImages.has(card.image)) {
      issues.push({
        id: `card-image-missing-${charId}-${cardId}`,
        type: 'warning',
        category: 'assets',
        characterId: charId,
        cardId,
        title: `${prefixLabel}تصویر "${card.image}" در assets تعریف نشده`,
        message: `کارت "${cardId}" از تصویر "${card.image}" استفاده می‌کند ولی در assets.images نیست.`,
      });
    }

    if (card.music && !definedMusic.has(card.music)) {
      issues.push({
        id: `card-music-missing-${charId}-${cardId}`,
        type: 'warning',
        category: 'assets',
        characterId: charId,
        cardId,
        title: `${prefixLabel}موسیقی "${card.music}" در assets تعریف نشده`,
        message: `کارت "${cardId}" از موزیک "${card.music}" استفاده می‌کند ولی در assets.music نیست.`,
      });
    }

    const type = card.type;
    const validTypes = ['auto', 'single_button', 'two_button', 'no_button'];
    if (!validTypes.includes(type)) {
      issues.push({
        id: `card-type-invalid-${charId}-${cardId}`,
        type: 'error',
        category: 'cards',
        characterId: charId,
        cardId,
        title: `${prefixLabel}نوع کارت "${cardId}" نامعتبر است (${type})`,
        message: `نوع کارت باید یکی از مقادیر: ${validTypes.join(', ')} باشد.`,
      });
    }

    if (type === 'auto') {
      if (!card.goto) {
        issues.push({
          id: `card-auto-goto-missing-${charId}-${cardId}`,
          type: 'error',
          category: 'goto',
          characterId: charId,
          cardId,
          title: `${prefixLabel}مقصد انتقال خودکار کارت "${cardId}" خالی است`,
          message: 'کارت‌های از نوع auto باید فیلد goto داشته باشند.',
        });
      } else {
        referencedGotos.add(card.goto);
        if (!cardKeys.has(card.goto)) {
          issues.push({
            id: `card-auto-goto-broken-${charId}-${cardId}`,
            type: 'error',
            category: 'goto',
            characterId: charId,
            cardId,
            title: `${prefixLabel}مقصد انتقال کارت "${cardId}" وجود ندارد`,
            message: `مقصد goto="${card.goto}" به کارت ناموجود در شخصیت «${charName}» اشاره می‌کند.`,
          });
        }
      }
    } else if (type === 'single_button') {
      if (!card.button || typeof card.button !== 'object') {
        issues.push({
          id: `card-single-btn-missing-${charId}-${cardId}`,
          type: 'error',
          category: 'cards',
          characterId: charId,
          cardId,
          title: `${prefixLabel}دکمه برای کارت "${cardId}" تعریف نشده است`,
          message: 'کارت‌های single_button نیازمند فیلد button هستند.',
        });
      } else {
        const btn = card.button;
        if (!btn.goto) {
          issues.push({
            id: `card-btn-goto-missing-${charId}-${cardId}`,
            type: 'warning',
            category: 'goto',
            characterId: charId,
            cardId,
            title: `${prefixLabel}دکمه کارت "${cardId}" مقصدی ندارد`,
            message: 'کلیک روی این دکمه باعث توقف در بازی خواهد شد.',
          });
        } else {
          referencedGotos.add(btn.goto);
          if (!cardKeys.has(btn.goto)) {
            issues.push({
              id: `card-btn-goto-broken-${charId}-${cardId}`,
              type: 'error',
              category: 'goto',
              characterId: charId,
              cardId,
              title: `${prefixLabel}مقصد دکمه کارت "${cardId}" وجود ندارد`,
              message: `دکمه به کارت ناموجود "${btn.goto}" لینک شده است.`,
            });
          }
        }
      }
    } else if (type === 'two_button') {
      if (!card.buttons || typeof card.buttons !== 'object') {
        issues.push({
          id: `card-two-btn-missing-${charId}-${cardId}`,
          type: 'error',
          category: 'cards',
          characterId: charId,
          cardId,
          title: `${prefixLabel}دکمه‌های کارت دو دکمه‌ای "${cardId}" تعریف نشده‌اند`,
          message: 'کارت‌های two_button نیازمند فیلد buttons شامل left و right هستند.',
        });
      } else {
        ['left', 'right'].forEach((side) => {
          const btn = card.buttons[side];
          if (!btn) {
            issues.push({
              id: `card-btn-${side}-missing-${charId}-${cardId}`,
              type: 'warning',
              category: 'cards',
              characterId: charId,
              cardId,
              title: `${prefixLabel}دکمه ${side === 'left' ? 'چپ' : 'راست'} در کارت "${cardId}" خالی است`,
              message: 'پیشنهاد می‌شود هر دو دکمه چپ و راست تنظیم شوند.',
            });
          } else if (btn.goto) {
            referencedGotos.add(btn.goto);
            if (!cardKeys.has(btn.goto)) {
              issues.push({
                id: `card-btn-${side}-goto-broken-${charId}-${cardId}`,
                type: 'error',
                category: 'goto',
                characterId: charId,
                cardId,
                title: `${prefixLabel}مقصد دکمه ${side === 'left' ? 'چپ' : 'راست'} کارت "${cardId}" وجود ندارد`,
                message: `دکمه ${side} به کارت ناموجود "${btn.goto}" لینک شده است.`,
              });
            }
          }
        });
      }
    }
  }

  // Conditions per character
  if (Array.isArray(charData.conditions)) {
    charData.conditions.forEach((cond: any, index: number) => {
      if (!cond || typeof cond !== 'object') return;
      if (cond.goto) {
        referencedGotos.add(cond.goto);
        if (!cardKeys.has(cond.goto)) {
          issues.push({
            id: `condition-goto-broken-${charId}-${index}`,
            type: 'error',
            category: 'conditions',
            characterId: charId,
            title: `${prefixLabel}مقصد شرط شماره ${index + 1} نامعتبر است`,
            message: `شرط بازی برای انتقال به "${cond.goto}" تنظیم شده ولی این کارت وجود ندارد.`,
          });
        }
      }
    });
  }

  // Orphan cards per character
  cardKeys.forEach((k) => {
    if (!referencedGotos.has(k)) {
      issues.push({
        id: `orphan-card-${charId}-${k}`,
        type: 'info',
        category: 'cards',
        characterId: charId,
        cardId: k,
        title: `${prefixLabel}کارت سرگردان (بدون ورودی): "${k}"`,
        message: 'هیچ کارتی، شرطی یا نقطه شروعی به این کارت متصل نیست.',
      });
    }
  });
}

export function validateGameJson(data: any): ValidationResult {
  const issues: ValidationIssue[] = [];

  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    return {
      isValid: false,
      errorsCount: 1,
      warningsCount: 0,
      issues: [
        {
          id: 'root-object',
          type: 'error',
          category: 'schema',
          title: 'ساختار کلی نامعتبر است',
          message: 'فایل ورودی باید یک آبجکت JSON معتبر باشد.',
        },
      ],
    };
  }

  // 1. Menu validation
  if (!data.menu || typeof data.menu !== 'object') {
    issues.push({
      id: 'menu-missing',
      type: 'error',
      category: 'schema',
      title: 'بخش منو (menu) موجود نیست',
      message: 'تنظیمات منوی اصلی بازی یافت نشد.',
    });
  } else {
    if (!data.menu.title || typeof data.menu.title !== 'string') {
      issues.push({
        id: 'menu-title-missing',
        type: 'warning',
        category: 'schema',
        title: 'عنوان بازی در منو (menu.title) خالی است',
        message: 'پیشنهاد می‌شود عنوان بازی (مثلاً «بلوف زن») در menu.title تنظیم شود.',
      });
    }
    if (typeof data.menu.start !== 'boolean') {
      issues.push({
        id: 'menu-start-boolean',
        type: 'warning',
        category: 'schema',
        title: 'وضعیت شروع منو نامشخص است',
        message: 'فیلد menu.start باید مقدار بولین (true یا false) باشد.',
      });
    }
    if (!data.menu.text || typeof data.menu.text !== 'string') {
      issues.push({
        id: 'menu-text-missing',
        type: 'warning',
        category: 'schema',
        title: 'متن معرفی بازی در منو خالی است',
        message: 'پیشنهاد می‌شود متن خوش‌آمدگویی در menu.text تنظیم شود.',
      });
    }
  }

  // 2. Versions
  if (!data.json_version) {
    issues.push({
      id: 'json_version-missing',
      type: 'warning',
      category: 'schema',
      title: 'نسخه فایل جیسون (json_version) تعیین نشده',
      message: 'نسخه فایل جیسون ثبت نشده است (مثلاً 2.0.0).',
    });
  }
  if (!data.game_version) {
    issues.push({
      id: 'game_version-missing',
      type: 'warning',
      category: 'schema',
      title: 'نسخه بازی متناظر (game_version) تعیین نشده',
      message: 'موتور بازی برای بررسی سازگاری به game_version نیاز دارد.',
    });
  }

  // 3. Assets
  const definedImages = new Set<string>();
  const definedMusic = new Set<string>();

  if (data.assets && typeof data.assets === 'object') {
    if (data.assets.images && typeof data.assets.images === 'object') {
      Object.keys(data.assets.images).forEach((key) => definedImages.add(key));
    }
    if (data.assets.music && typeof data.assets.music === 'object') {
      Object.keys(data.assets.music).forEach((key) => definedMusic.add(key));
    }
  } else {
    issues.push({
      id: 'assets-missing',
      type: 'warning',
      category: 'assets',
      title: 'بخش اسناد و رسانه‌ها (assets) وجود ندارد',
      message: 'تصاویر و صداها در بخش assets تعریف نشده‌اند.',
    });
  }

  // 4. Characters (v2.0.0) or Legacy flat cards (v1.0.x fallback)
  if (data.characters && typeof data.characters === 'object' && !Array.isArray(data.characters)) {
    const charEntries = Object.entries<any>(data.characters);
    if (charEntries.length === 0) {
      issues.push({
        id: 'characters-empty',
        type: 'error',
        category: 'schema',
        title: 'هیچ شخصیتی (characters) تعریف نشده است',
        message: 'ساختار بازی باید حداقل یک شخصیت در بخش characters داشته باشد.',
      });
    } else {
      for (const [charId, charData] of charEntries) {
        if (!charData || typeof charData !== 'object') {
          issues.push({
            id: `character-corrupted-${charId}`,
            type: 'error',
            category: 'schema',
            characterId: charId,
            title: `ساختار شخصیت "${charId}" نامعتبر است`,
            message: 'محتوای هر شخصیت باید یک آبجکت معتبر باشد.',
          });
          continue;
        }
        const charName = typeof charData.name === 'string' && charData.name.trim() ? charData.name : charId;
        if (!charData.name || typeof charData.name !== 'string') {
          issues.push({
            id: `character-name-missing-${charId}`,
            type: 'warning',
            category: 'schema',
            characterId: charId,
            title: `نام نمایشی شخصیت "${charId}" خالی است`,
            message: 'پیشنهاد می‌شود فیلد name برای شخصیت ثبت شود.',
          });
        }
        validateCharacterSection(
          charId,
          charName,
          charData,
          definedImages,
          definedMusic,
          issues,
          `[${charName}] `
        );
      }
    }
  } else if (data.cards && typeof data.cards === 'object') {
    // Legacy v1.0.x format compatibility notice
    issues.push({
      id: 'legacy-v1-notice',
      type: 'info',
      category: 'schema',
      title: 'ساختار نسخه قدیمی (v1) شناسایی شد',
      message: 'پس از ورود، سناریو به‌صورت خودکار به ساختار چندشخصیتی نسخه ۲ (characters) تبدیل می‌شود.',
    });
    validateCharacterSection('main', 'اصلی', data, definedImages, definedMusic, issues, '');
  } else {
    issues.push({
      id: 'characters-missing',
      type: 'error',
      category: 'schema',
      title: 'بخش شخصیت‌ها (characters) یافت نشد',
      message: 'فایل JSON باید شامل بخش characters و کارت‌های داستانی باشد.',
    });
  }

  const errorsCount = issues.filter((i) => i.type === 'error').length;
  const warningsCount = issues.filter((i) => i.type === 'warning').length;

  return {
    isValid: errorsCount === 0,
    errorsCount,
    warningsCount,
    issues,
  };
}

export function normalizeToGameDataV2(raw: any): GameData {
  if (raw && raw.characters && typeof raw.characters === 'object') {
    const normalizedChars: Record<string, GameCharacter> = {};
    for (const [charId, charVal] of Object.entries<any>(raw.characters)) {
      normalizedChars[charId] = {
        name: charVal?.name || charId,
        start: charVal?.start || Object.keys(charVal?.cards || {})[0] || '',
        cards: charVal?.cards || {},
        conditions: Array.isArray(charVal?.conditions) ? charVal.conditions : [],
      };
    }

    return {
      json_version: String(raw.json_version || '2.0.0'),
      game_version: String(raw.game_version || '1.0.0'),
      menu: {
        title: raw.menu?.title || 'بلوف زن',
        start: raw.menu?.start ?? true,
        music: raw.menu?.music || 'menu',
        text: raw.menu?.text || '',
      },
      assets: {
        images: raw.assets?.images || {},
        music: raw.assets?.music || {},
      },
      characters: normalizedChars,
    };
  }

  // Legacy v1 migration into single default character
  return {
    json_version: '2.0.0',
    game_version: String(raw?.game_version || '1.0.0'),
    menu: {
      title: raw?.menu?.title || 'بلوف زن',
      start: raw?.menu?.start ?? true,
      music: raw?.menu?.music || 'menu',
      text: raw?.menu?.text || '',
    },
    assets: {
      images: raw?.assets?.images || {},
      music: raw?.assets?.music || {},
    },
    characters: {
      trump: {
        name: 'ترامپ',
        start: raw?.start || Object.keys(raw?.cards || {})[0] || 'intro',
        cards: raw?.cards || {},
        conditions: Array.isArray(raw?.conditions) ? raw.conditions : [],
      },
    },
  };
}

export const validateGamblerJson = validateGameJson;
