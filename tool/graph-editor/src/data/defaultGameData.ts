import { GameData } from '../types';

export const DEFAULT_GAME_DATA: GameData = {
  json_version: '2.0.0',
  game_version: '1.0.0',
  menu: {
    title: 'بلوف زن',
    start: true,
    music: 'menu',
    text: 'به بازی «بلوف زن» خوش آمدید! یکی از سه شخصیت را انتخاب کنید و با بلوف‌ها و تصمیم‌هایتان سرنوشت را رقم بزنید.',
  },
  assets: {
    images: {
      trump_intro: 'images/trump_intro.png',
      netanyahu_intro: 'images/netanyahu_intro.png',
      bolton_intro: 'images/bolton_intro.png',
      oval_office: 'images/oval_office.png',
      war_room: 'images/war_room.png',
      un_speech: 'images/un_speech.png',
      win: 'images/win.png',
      lose: 'images/lose.png',
    },
    music: {
      menu: 'assets/music/menu.mp3',
      intro: 'sounds/intro.ogg',
      tension: 'sounds/tension.ogg',
      action: 'sounds/action.ogg',
      sad: 'assets/music/gameover.mp3',
      win: 'sounds/win.ogg',
    },
  },
  characters: {
    trump: {
      name: 'ترامپ',
      start: 'intro',
      cards: {
        intro: {
          type: 'auto',
          title: 'شروع بازی ترامپ',
          text: 'نمونه کارت خودکار: ترامپ وارد اتاق بیضی می‌شود و آماده یک بلوف بزرگ است.',
          image: 'trump_intro',
          music: 'intro',
          delay: 3,
          goto: 'trump_card_1',
        },
        trump_card_1: {
          type: 'two_button',
          title: 'تصمیم اول ترامپ',
          text: 'نمونه کارت دودکمه‌ای: بحران رسانه‌ای بالا گرفته است. چه واکنشی نشان می‌دهید؟',
          image: 'oval_office',
          music: 'tension',
          buttons: {
            left: {
              label: 'تهدید در تروث‌سوشال',
              color: 'red',
              effects: {
                popularity: '+2',
                power: '+1',
                security: '-1',
                wealth: '+0',
              },
              goto: 'trump_card_2',
            },
            right: {
              label: 'پیشنهاد معامله فوری',
              color: 'green',
              effects: {
                popularity: '+1',
                power: '-1',
                security: '+1',
                wealth: '+2',
              },
              goto: 'trump_card_2',
            },
          },
        },
        trump_card_2: {
          type: 'single_button',
          title: 'پیامد تصمیم ترامپ',
          text: 'نمونه کارت تک‌دکمه‌ای: رسانه‌ها در حال بررسی نتیجه بلوف شما هستند.',
          image: 'un_speech',
          music: 'action',
          button: {
            label: 'مشاهده نتیجه نهایی',
            color: 'brown',
            effects: {
              popularity: '+0',
              power: '+1',
              security: '-1',
              wealth: '-1',
            },
            goto: 'ending_trump_win',
          },
        },
        ending_trump_win: {
          type: 'single_button',
          title: 'پایان پیروزی ترامپ',
          text: 'بلوف شما گرفت و در صدر اخبار ماندید!',
          image: 'win',
          music: 'win',
          button: {
            label: 'شروع مجدد',
            color: 'green',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
        ending_trump_lose: {
          type: 'single_button',
          title: 'پایان شکست ترامپ',
          text: 'بلوف شما لو رفت و همه‌چیز از دست رفت.',
          image: 'lose',
          music: 'sad',
          button: {
            label: 'تلاش دوباره',
            color: 'red',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
      },
      conditions: [
        {
          when: {
            op: 'or',
            rules: [
              { stat: 'popularity', cmp: '<=', value: 0 },
              { stat: 'wealth', cmp: '<=', value: 0 },
            ],
          },
          goto: 'ending_trump_lose',
        },
        {
          when: {
            op: 'and',
            rules: [
              { stat: 'popularity', cmp: '>=', value: 8 },
              { stat: 'power', cmp: '>=', value: 7 },
            ],
          },
          goto: 'ending_trump_win',
        },
      ],
    },
    netanyahu: {
      name: 'نتانیاهو',
      start: 'intro',
      cards: {
        intro: {
          type: 'auto',
          title: 'شروع بازی نتانیاهو',
          text: 'نمونه کارت خودکار: نتانیاهو با یک نمودار و ماژیک آماده سخنرانی می‌شود.',
          image: 'netanyahu_intro',
          music: 'intro',
          delay: 3,
          goto: 'netanyahu_card_1',
        },
        netanyahu_card_1: {
          type: 'two_button',
          title: 'تصمیم اول نتانیاهو',
          text: 'نمونه کارت دودکمه‌ای: فشارهای امنیتی و سیاسی همزمان زیاد شده است.',
          image: 'war_room',
          music: 'tension',
          buttons: {
            left: {
              label: 'عملیات پنهانی',
              color: 'red',
              effects: {
                popularity: '-1',
                power: '+2',
                security: '-2',
                wealth: '-1',
              },
              goto: 'netanyahu_card_2',
            },
            right: {
              label: 'سخنرانی نمایشی',
              color: 'brown',
              effects: {
                popularity: '+2',
                power: '+1',
                security: '+0',
                wealth: '-1',
              },
              goto: 'netanyahu_card_2',
            },
          },
        },
        netanyahu_card_2: {
          type: 'single_button',
          title: 'واکنش ائتلاف',
          text: 'نمونه کارت تک‌دکمه‌ای: کابینه منتظر تصمیم بعدی شماست.',
          image: 'un_speech',
          music: 'action',
          button: {
            label: 'ادامه مسیر',
            color: 'green',
            effects: {
              popularity: '-1',
              power: '+1',
              security: '+1',
              wealth: '+0',
            },
            goto: 'ending_netanyahu_win',
          },
        },
        ending_netanyahu_win: {
          type: 'single_button',
          title: 'پایان بقای نتانیاهو',
          text: 'ائتلاف حفظ شد و بازی را به نفع خود تمام کردید.',
          image: 'win',
          music: 'win',
          button: {
            label: 'شروع مجدد',
            color: 'green',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
        ending_netanyahu_lose: {
          type: 'single_button',
          title: 'پایان سقوط نتانیاهو',
          text: 'امنیت و محبوبیت سقوط کرد و کابینه از هم پاشید.',
          image: 'lose',
          music: 'sad',
          button: {
            label: 'تلاش دوباره',
            color: 'red',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
      },
      conditions: [
        {
          when: {
            op: 'or',
            rules: [
              { stat: 'security', cmp: '<=', value: 0 },
              { stat: 'power', cmp: '<=', value: 0 },
            ],
          },
          goto: 'ending_netanyahu_lose',
        },
        {
          when: {
            op: 'and',
            rules: [
              { stat: 'power', cmp: '>=', value: 8 },
              { stat: 'security', cmp: '>=', value: 7 },
            ],
          },
          goto: 'ending_netanyahu_win',
        },
      ],
    },
    bolton: {
      name: 'بلتون',
      start: 'intro',
      cards: {
        intro: {
          type: 'auto',
          title: 'شروع بازی بلتون',
          text: 'نمونه کارت خودکار: جان بلتون با پوشه طرح‌های نظامی وارد پنتاگون می‌شود.',
          image: 'bolton_intro',
          music: 'intro',
          delay: 3,
          goto: 'bolton_card_1',
        },
        bolton_card_1: {
          type: 'two_button',
          title: 'پیشنهاد بلتون',
          text: 'نمونه کارت دودکمه‌ای: کدام گزینه را روی میز کاخ سفید می‌گذارید؟',
          image: 'war_room',
          music: 'tension',
          buttons: {
            left: {
              label: 'حمله فوری',
              color: 'red',
              effects: {
                popularity: '-2',
                power: '+2',
                security: '-2',
                wealth: '-2',
              },
              goto: 'bolton_card_2',
            },
            right: {
              label: 'تشدید تحریم‌ها',
              color: 'brown',
              effects: {
                popularity: '+0',
                power: '+1',
                security: '+1',
                wealth: '-1',
              },
              goto: 'bolton_card_2',
            },
          },
        },
        bolton_card_2: {
          type: 'single_button',
          title: 'گزارش اتاق جنگ',
          text: 'نمونه کارت تک‌دکمه‌ای: ژنرال‌ها منتظر دستور نهایی هستند.',
          image: 'oval_office',
          music: 'action',
          button: {
            label: 'فشار بیشتر',
            color: 'red',
            effects: {
              popularity: '-1',
              power: '+1',
              security: '-1',
              wealth: '-1',
            },
            goto: 'ending_bolton_win',
          },
        },
        ending_bolton_win: {
          type: 'single_button',
          title: 'پایان پیروزی بلتون',
          text: 'طرح شما با حداکثر قدرت اجرایی شد.',
          image: 'win',
          music: 'win',
          button: {
            label: 'شروع مجدد',
            color: 'green',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
        ending_bolton_lose: {
          type: 'single_button',
          title: 'پایان برکناری بلتون',
          text: 'اختلافات بالا گرفت و با توییت رئیس‌جمهور اخراج شدید.',
          image: 'lose',
          music: 'sad',
          button: {
            label: 'تلاش دوباره',
            color: 'red',
            effects: {
              popularity: 5,
              power: 5,
              security: 5,
              wealth: 5,
            },
            goto: 'intro',
          },
        },
      },
      conditions: [
        {
          when: {
            op: 'or',
            rules: [
              { stat: 'power', cmp: '<=', value: 0 },
              { stat: 'wealth', cmp: '<=', value: 0 },
            ],
          },
          goto: 'ending_bolton_lose',
        },
        {
          when: {
            op: 'and',
            rules: [
              { stat: 'power', cmp: '>=', value: 8 },
              { stat: 'security', cmp: '>=', value: 6 },
            ],
          },
          goto: 'ending_bolton_win',
        },
      ],
    },
  },
};

export const DEFAULT_GAMBLER_DATA = DEFAULT_GAME_DATA;
