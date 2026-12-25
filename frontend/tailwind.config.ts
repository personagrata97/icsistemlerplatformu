import type { Config } from 'tailwindcss'
import plugin from 'tailwindcss/plugin'
import { TEMA_DEGISKENLERI, TEMA_SINIFLARI } from './lib/theme-colors'

const config: Config = {
    darkMode: 'class',
    content: [
        './pages/**/*.{js,ts,jsx,tsx,mdx}',
        './components/**/*.{js,ts,jsx,tsx,mdx}',
        './app/**/*.{js,ts,jsx,tsx,mdx}',
        './lib/**/*.{js,ts,jsx,tsx,mdx}',
    ],
    theme: {
        extend: {
            colors: {
                // Kurum rengi; Kurum Bilgileri ekranından gelir (backend/src/common/kurum)
                primary: {
                    DEFAULT: 'rgb(var(--kurum) / <alpha-value>)',
                    hover: 'rgb(var(--kurum-koyu) / <alpha-value>)',
                },
                // Renkli zemin üzerindeki parlaklık; koyu temada da beyaz kalır.
                parlak: '#ffffff',
            },
            backgroundColor: TEMA_SINIFLARI.bg,
            gradientColorStops: TEMA_SINIFLARI.bg,
            textColor: { ...TEMA_SINIFLARI.text, primary: { DEFAULT: 'rgb(var(--kurum-yazi) / <alpha-value>)', hover: 'rgb(var(--kurum-koyu) / <alpha-value>)' } },
            borderColor: { ...TEMA_SINIFLARI.border, DEFAULT: 'rgb(var(--border-gray-200) / 1)' },
            divideColor: TEMA_SINIFLARI.border,
            // Yazı boyutu merdiveni: 2xs 11, xs 12, kart 13, sm 14, baslik 15, base 16. Bunların dışında boyut yazılmaz.
            fontSize: { '2xs': ['11px', '16px'], kart: ['13px', '18px'], baslik: ['15px', '20px'] },
            fontFamily: {
                sans: ['var(--font-poppins)', 'sans-serif'],
                mono: ['var(--font-poppins)', 'sans-serif'],
                serif: ['var(--font-poppins)', 'sans-serif'],
            },
        },
    },
    plugins: [
        plugin(({ addBase }) => {
            addBase({
                ':root': TEMA_DEGISKENLERI.acik,
                '@media screen': { 'html.dark': TEMA_DEGISKENLERI.koyu },
            })
        }),
    ],
}
export default config
