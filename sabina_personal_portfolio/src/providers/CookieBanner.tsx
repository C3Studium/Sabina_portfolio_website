// Lišta k souhlasu — nejmenší, co obstojí.
//
// Stav drží `CookiesProvider`; tenhle soubor je jen jeho obličej. Proto se dá
// přepsat celý, aniž by se cokoli jiného dozvědělo — a přepsat by se měl:
// vzhled téhle věci je vzhled webu, ne knihovny.
//
// Odmítnout musí být stejně snadné jako přijmout, jinak to není souhlas.
// Obě volby jsou tedy tlačítko vedle sebe; podrobnosti jsou až třetí.

import { useState } from 'react'
import { AnimatePresence, motion, useReducedMotion } from 'framer-motion'

import { useInStudio } from '@c3studium/valecms/edit'
import { useCookies } from './CookiesProvider'
import { useGate } from '@/motion/LoadProvider'
import { useLanguageSettled } from '@/components/layout/language'
import { useT } from '@/lib/i18n'
import styles from './CookieBanner.module.scss'

export default function CookieBanner() {
    const { showBanner: wanted, categories, preferences, acceptAll, rejectAll, savePreferences } = useCookies()
    const [detail, setDetail] = useState(false)
    const [draft, setDraft] = useState(preferences)
    const reduced = useReducedMotion()
    const t = useT()
    // Lišta stojí mimo `main`, takže ji opona nedrží — a framer jí píše krytí
    // inline, takže by ji nepodržel ani `data-motion-hold`. Počká si tedy na
    // bránu: ukáže se až s ostatními slovy, ne přes oponu.
    const { go } = useGate()
    // Ve Studiu (náhled i snímky karet) lišta překrývá, co se upravuje.
    const inStudio = useInStudio()
    // Nejdřív otázka na jazyk (components/layout/language) — stojí ve stejném
    // rohu a lišta by jinak mluvila jazykem, který si návštěvník nevybral.
    const settled = useLanguageSettled()
    const showBanner = wanted && go && !inStudio && settled

    const toggle = (id: string) => setDraft((prev) => ({ ...prev, [id]: !prev[id] }))

    return (
        <AnimatePresence>
            {showBanner && (
                <motion.div
                    className={styles.wrap}
                    initial={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                    animate={{ opacity: 1, y: 0 }}
                    exit={reduced ? { opacity: 0 } : { opacity: 0, y: 24 }}
                    transition={{ duration: 0.3, ease: 'easeOut' }}
                    // Lišta o souhlasu není hlášení, které by mělo skočit do
                    // řeči čtečce uprostřed věty — ale odejít se nedá bez ní.
                    role="dialog"
                    // Podle tohohle ji najde otázka na pohyb (MotionChoice) —
                    // ne podle aria-label, ten se překládá.
                    data-cookie-banner=""
                    aria-label={t({ cs: 'Souhlas se soubory cookie', en: 'Cookie consent' })}
                >
                    <div className={styles.card}>
                        <p className={styles.text}>
                            {t({
                                cs: 'Používáme cookies, aby web fungoval a abychom věděli, co je na něm k užitku. Bez souhlasu zůstanou jen ty nezbytné.',
                                en: 'I use cookies to keep the site running and to see what people find useful. Without your consent, only the necessary ones stay.',
                            })}
                        </p>

                        {detail && (
                            <div className={styles.list}>
                                {categories.map((category) => (
                                    <label key={category.id} className={styles.item}>
                                        <input
                                            type="checkbox"
                                            checked={Boolean(draft[category.id])}
                                            disabled={category.locked}
                                            onChange={() => toggle(category.id)}
                                        />
                                        <span>
                                            <span className={styles.name}>{t({ cs: category.name, en: category.en?.name })}</span>
                                            <span className={styles.note}>{t({ cs: category.description, en: category.en?.description })}</span>
                                        </span>
                                    </label>
                                ))}
                            </div>
                        )}

                        <div className={styles.row}>
                            {detail ? (
                                <button type="button" className={`${styles.button} ${styles.primary}`} onClick={() => savePreferences(draft)}>
                                    {t({ cs: 'Uložit volbu', en: 'Save choice' })}
                                </button>
                            ) : (
                                <button type="button" className={`${styles.button} ${styles.primary}`} onClick={acceptAll}>
                                    {t({ cs: 'Přijmout vše', en: 'Accept all' })}
                                </button>
                            )}
                            <button type="button" className={styles.button} onClick={rejectAll}>
                                {t({ cs: 'Jen nezbytné', en: 'Necessary only' })}
                            </button>
                            <button type="button" className={styles.plain} onClick={() => setDetail((open) => !open)}>
                                {detail ? t({ cs: 'Skrýt', en: 'Hide' }) : t({ cs: 'Nastavení', en: 'Settings' })}
                            </button>
                        </div>
                    </div>
                </motion.div>
            )}
        </AnimatePresence>
    )
}
