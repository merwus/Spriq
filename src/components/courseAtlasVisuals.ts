import { Activity, BookOpen, Braces, ChartNoAxesColumn, Focus, GraduationCap, Languages, Palette, Sigma } from 'lucide-react';

// Each direction keeps a recognisable hue and symbol in both themes. Thin channels
// separate the regions; the muted ink is deliberately darker than the old borders.
function tone(icon: typeof Braces, light: string, dark: string, ink: string, paleInk: string) {
  const scale = (base: string, target: string, steps: number[]) =>
    steps.map(p => `color-mix(in srgb, ${base} ${100-p}%, ${target})`);
  return {
    icon, fillLight: light, fillDark: dark, textLight: ink, textDark: paleInk,
    strokeLight: `color-mix(in srgb, ${light} 80%, ${ink})`,
    strokeDark: `color-mix(in srgb, ${dark} 78%, ${paleInk})`,
    subShadesLight: scale(light, '#ffffff', [30, 2, 45, 16, 36]),
    subShadesDark: scale(dark, paleInk, [12, 0, 7, 17, 3]),
  };
}

export const ATLAS_TONES: Record<string, ReturnType<typeof tone>> = {
  'Программирование': tone(Braces, '#acd4bf', '#285745', '#173e30', '#ecfff4'),
  'Иностранные языки': tone(Languages, '#bbcde6', '#344c6b', '#253856', '#eff5ff'),
  'Бизнес и финансы': tone(ChartNoAxesColumn, '#e8d5a4', '#625332', '#4b3b1a', '#fff6db'),
  'Математика и наука': tone(Sigma, '#b9d6dd', '#30555d', '#24444b', '#e7fcff'),
  'Подготовка к экзаменам': tone(GraduationCap, '#edc2a8', '#624536', '#503023', '#fff0e6'),
  'История и гуманитарные': tone(BookOpen, '#ccc5df', '#4d4463', '#3e334f', '#f4efff'),
  'Личная эффективность': tone(Focus, '#dfc9d8', '#5b4558', '#473343', '#ffeffa'),
  'Дизайн и творчество': tone(Palette, '#e5c1c6', '#64444d', '#513039', '#ffedf1'),
  'Медицина и здоровье': tone(Activity, '#b7d9d0', '#30584f', '#24453d', '#eafff8'),
};
