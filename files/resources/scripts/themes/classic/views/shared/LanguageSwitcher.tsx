import { useState } from 'react';
import { Globe } from 'lucide-react';
import {
    Button,
    cn,
    ContentBox,
    DropdownMenu,
    Icon,
    reloadInLanguage,
    Select,
    SlidingIndicator,
    SpinnerOverlay,
} from '@/sdk';
import { __, currentLanguage, LANGUAGES } from '@/sdk';
import type { AccountLanguageModel } from '@/sdk/theme';

const langAttribute = (code: string) => (code === 'zh' ? 'zh-Hant' : code);

/** Top bar menu for a signed in user: saves the language on the account and reloads. */
export function LanguageMenu({ model, triggerClassName }: { model: AccountLanguageModel; triggerClassName?: string }) {
    const current = model.options.find(({ code }) => code === model.current);

    return (
        <>
            <SpinnerOverlay visible={model.saving} />
            <DropdownMenu
                triggerClassName={triggerClassName}
                triggerContent={
                    <>
                        <Icon icon={Globe} aria-hidden />
                        <span className='sr-only'>{__('Language')}</span>
                        {current && (
                            <span lang={langAttribute(current.code)} className='hidden md:inline' aria-hidden>
                                {current.label}
                            </span>
                        )}
                    </>
                }
            >
                {model.options.map(({ code, label }) => (
                    <DropdownMenu.Item
                        key={code}
                        checked={code === model.current}
                        disabled={model.saving}
                        onClick={() => model.save(code)}
                    >
                        <span lang={langAttribute(code)}>{label}</span>
                    </DropdownMenu.Item>
                ))}
            </DropdownMenu>
        </>
    );
}

/** Sign-in pages: a segmented toggle; nobody is signed in yet, so the choice is only remembered in this browser. */
export function AuthLanguageLinks({ className }: { className?: string }) {
    return (
        <div
            className={cn(
                'inline-flex items-center gap-1 rounded-xl border border-border bg-card/70 p-1 text-sm shadow-lg backdrop-blur-md',
                className
            )}
            role='group'
            aria-label={__('Language')}
        >
            <SlidingIndicator className='bg-primary/25' />
            {LANGUAGES.map(({ code, label }) => (
                <button
                    key={code}
                    type='button'
                    lang={langAttribute(code)}
                    aria-pressed={code === currentLanguage}
                    onClick={() => reloadInLanguage(code)}
                    className={cn(
                        'cursor-pointer rounded-lg border-0 px-4 py-2 tracking-wide transition-colors duration-150',
                        code === currentLanguage
                            ? 'bg-primary/25 font-semibold text-foreground'
                            : 'bg-transparent text-muted-foreground hover:bg-foreground/5 hover:text-foreground'
                    )}
                >
                    {label}
                </button>
            ))}
        </div>
    );
}

/** Account settings card. The language applies to the panel and to emails sent to the user. */
export function LanguageCard({ model, className }: { model: AccountLanguageModel; className?: string }) {
    const [language, setLanguage] = useState<string>(model.current);
    const isPending = model.saving;

    return (
        <ContentBox className={className} title={__('Language')}>
            <SpinnerOverlay size='large' visible={isPending} />
            <label htmlFor='account_language' className='block text-sm text-muted-foreground mb-2'>
                {__('Display language')}
            </label>
            <Select
                id='account_language'
                value={language}
                options={model.options.map(({ code, label }) => ({ value: code, label }))}
                onChange={(value) => setLanguage(String(value))}
                disabled={isPending}
            />
            <p className='mt-2 text-xs text-muted-foreground'>{__('Used for the panel and for emails sent to you.')}</p>
            <div className='mt-6'>
                <Button
                    type='button'
                    disabled={isPending || language === model.current}
                    isLoading={isPending}
                    onClick={() => model.save(language)}
                >
                    {__('Save')}
                </Button>
            </div>
        </ContentBox>
    );
}
