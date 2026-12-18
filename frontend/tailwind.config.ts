import type { Config } from 'tailwindcss'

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
                primary: {
                    DEFAULT: '#009c45',
                    hover: '#007a36',
                },
                emlakBlue: {
                    DEFAULT: '#0073b7',
                    hover: '#005a91',
                },
                emlakRed: {
                    DEFAULT: '#e11d48',
                    hover: '#be123c',
                },
                emlakNavy: {
                    DEFAULT: '#1e1b4b',
                    hover: '#0f172a',
                },
                secondary: '#f3f4f6',
                danger: '#ef4444',
                warning: '#f59e0b',
                success: '#10b981',
                info: '#3b82f6',
            },
            fontFamily: {
                sans: ['var(--font-poppins)', 'sans-serif'],
                mono: ['var(--font-poppins)', 'sans-serif'],
                serif: ['var(--font-poppins)', 'sans-serif'],
            },
        },
    },
    plugins: [],
}
export default config
