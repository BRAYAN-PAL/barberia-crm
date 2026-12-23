/** Tokens tomados del diseño de Stitch: «Atelier Noir & Amber» */
const design = {darkMode:"class",theme:{extend:{colors:{"secondary-fixed":"#ffddbb","tertiary":"#c8c6c9","on-background":"#e5e1e4","secondary-container":"#67400d","background":"#131315","outline-variant":"#554336","surface-bright":"#39393b","inverse-on-surface":"#303032","primary-fixed-dim":"#ffb77d","secondary-fixed-dim":"#f5bc7e","surface-dim":"#131315","tertiary-container":"#919094","on-error":"#690005","on-primary":"#4d2600","tertiary-fixed-dim":"#c8c6c9","on-error-container":"#ffdad6","on-surface-variant":"#dbc2b0","on-primary-fixed":"#2f1500","on-tertiary":"#303033","primary-fixed":"#ffdcc3","outline":"#a38c7c","secondary":"#f5bc7e","surface-container-highest":"#353437","tertiary-fixed":"#e4e1e5","on-secondary-fixed":"#2b1700","surface-container-high":"#2a2a2c","on-primary-container":"#432100","surface-variant":"#353437","surface-container-lowest":"#0e0e10","on-surface":"#e5e1e4","on-secondary-fixed-variant":"#653e0b","surface":"#131315","surface-container-low":"#1b1b1d","on-primary-fixed-variant":"#6e3900","primary-container":"#d97707","on-tertiary-container":"#29292c","primary":"#ffb77d","inverse-surface":"#e5e1e4","error":"#ffb4ab","on-tertiary-fixed":"#1b1b1e","on-secondary-container":"#e5ae71","on-tertiary-fixed-variant":"#47464a","surface-container":"#201f21","inverse-primary":"#904d00","error-container":"#93000a","surface-tint":"#ffb77d","on-secondary":"#482900"},borderRadius:{"DEFAULT":"0.25rem","lg":"0.5rem","xl":"0.75rem","full":"9999px"},spacing:{"space-md":"1rem","space-lg":"1.5rem","margin":"2rem","gutter-mobile":"1rem","space-sm":"0.5rem","gutter":"1.5rem","space-xs":"0.25rem","margin-mobile":"1rem","space-xl":"2.5rem"},fontFamily:{"label-lg":["Plus Jakarta Sans"],"body-sm":["Plus Jakarta Sans"],"headline-lg":["Playfair Display"],"label-md":["Plus Jakarta Sans"],"label-sm":["Plus Jakarta Sans"],"title-lg":["Plus Jakarta Sans"],"title-md":["Plus Jakarta Sans"],"body-lg":["Plus Jakarta Sans"],"headline-lg-mobile":["Playfair Display"],"headline-sm":["Playfair Display"],"display-lg":["Playfair Display"],"display-lg-mobile":["Playfair Display"],"body-md":["Plus Jakarta Sans"],"headline-md":["Playfair Display"]},fontSize:{"label-lg":["14px",{lineHeight:"20px",letterSpacing:"0.02em",fontWeight:"600"}],"body-sm":["12px",{lineHeight:"18px",letterSpacing:"0.01em",fontWeight:"400"}],"headline-lg":["32px",{lineHeight:"40px",letterSpacing:"-0.01em",fontWeight:"600"}],"label-md":["12px",{lineHeight:"16px",letterSpacing:"0.04em",fontWeight:"600"}],"label-sm":["11px",{lineHeight:"14px",letterSpacing:"0.06em",fontWeight:"700"}],"title-lg":["18px",{lineHeight:"26px",letterSpacing:"-0.01em",fontWeight:"600"}],"title-md":["16px",{lineHeight:"24px",letterSpacing:"0",fontWeight:"600"}],"body-lg":["16px",{lineHeight:"26px",letterSpacing:"0",fontWeight:"400"}],"headline-lg-mobile":["26px",{lineHeight:"34px",letterSpacing:"0",fontWeight:"600"}],"headline-sm":["20px",{lineHeight:"28px",letterSpacing:"0",fontWeight:"500"}],"display-lg":["48px",{lineHeight:"56px",letterSpacing:"-0.02em",fontWeight:"700"}],"display-lg-mobile":["32px",{lineHeight:"40px",letterSpacing:"-0.01em",fontWeight:"700"}],"body-md":["14px",{lineHeight:"22px",letterSpacing:"0",fontWeight:"400"}],"headline-md":["24px",{lineHeight:"32px",letterSpacing:"0",fontWeight:"600"}]}}}};

// App typography stays in Jakarta; Playfair is reserved for the barbería wordmark.
Object.assign(design.theme.extend.colors, {
  background: '#101010', surface: '#101010', 'surface-dim': '#101010',
  'surface-container-lowest': '#101010', 'surface-container-low': '#191919',
  'surface-container': '#202020', 'surface-container-high': '#282828',
  'surface-container-highest': '#343434', 'surface-bright': '#393939',
  'outline-variant': '#3a3a3a', outline: '#999999',
  'on-surface': '#f2f2f2', 'on-background': '#f2f2f2', 'on-surface-variant': '#b5b3ae',
  primary: '#e9b777', 'primary-container': '#e9b777', 'on-primary-container': '#21170b',
});
for (const name of Object.keys(design.theme.extend.fontFamily)) {
  design.theme.extend.fontFamily[name] = ['Plus Jakarta Sans', 'system-ui', 'sans-serif'];
}
Object.assign(design.theme.extend.fontSize, {
  'body-sm': ['13px', { lineHeight: '20px', letterSpacing: '0', fontWeight: '400' }],
  'headline-lg': ['28px', { lineHeight: '36px', letterSpacing: '-0.035em', fontWeight: '600' }],
  'headline-lg-mobile': ['24px', { lineHeight: '32px', letterSpacing: '-0.03em', fontWeight: '600' }],
  'display-lg': ['30px', { lineHeight: '38px', letterSpacing: '-0.035em', fontWeight: '600' }],
  'label-lg': ['14px', { lineHeight: '20px', letterSpacing: '0', fontWeight: '500' }],
  'label-md': ['12px', { lineHeight: '18px', letterSpacing: '0', fontWeight: '500' }],
});

// Semantic colors retain their original values in dark mode and support opacity utilities.
for (const [name, hex] of Object.entries(design.theme.extend.colors)) {
  const channels = hex.slice(1).match(/.{2}/g).map((value) => parseInt(value, 16)).join(' ');
  design.theme.extend.colors[name] = `rgb(var(--theme-${name}, ${channels}) / <alpha-value>)`;
}

/** @type {import('tailwindcss').Config} */
export default {
  darkMode: 'class',
  content: ['./index.html', './src/**/*.{js,jsx}'],
  theme: design.theme,
  plugins: [],
};
