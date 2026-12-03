export interface StatDefinition {
  key: 'popularity' | 'power' | 'security' | 'wealth';
  name: string;
  shortName: string;
}

export const GAME_STATS: StatDefinition[] = [
  { key: 'popularity', name: 'محبوبیت', shortName: 'محبوبیت' },
  { key: 'power', name: 'قدرت', shortName: 'قدرت' },
  { key: 'security', name: 'امنیت', shortName: 'امنیت' },
  { key: 'wealth', name: 'ثروت', shortName: 'ثروت' },
];

export const STAT_LABELS: Record<string, string> = {
  popularity: 'محبوبیت',
  power: 'قدرت',
  security: 'امنیت',
  wealth: 'ثروت',
  // Legacy fallback labels if an older JSON is imported
  truth_social: 'تروث سوشال',
  deep_state: 'دیپ استیت',
};
