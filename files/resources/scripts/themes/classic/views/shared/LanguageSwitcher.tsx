import { useState } from 'react';
import { Languages } from 'lucide-react';
import { Button, cn, ContentBox, DropdownMenu, Icon, reloadInLanguage, Select, SpinnerOverlay } from '@/sdk';
import { __, currentLanguage, LANGUAGES } from '@/sdk';
import type { AccountLanguageModel } from '@/sdk/theme';

const langAttribute = (code: string) => (code === 'zh' ? 'zh-Hant' : code);

/** Top bar menu for a signed in user: saves the language on the account and reloads. */
export function LanguageMenu({ model, triggerClassName }: { model: AccountLanguageModel; triggerClassName?: string }) {
    return (
        <>
            <SpinnerOverlay visible={model.saving} />
            <DropdownMenu
                triggerClassName={triggerClassName}
                triggerContent={
                    <>
                        <Icon icon={Languages} aria-hidden />
                        <span className='sr-only'>{__('Language')}</span>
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

/** Sign-in pages: nobody is signed in yet, so the choice is only remembered in this browser. */
export function AuthLanguageLinks({ className }: { className?: string }) {
    return (
        <div
            className={cn('flex items-center justify-center gap-2 text-xs', className)}
            role='group'
            aria-label={__('Language')}
        >
            <Icon icon={Languages} aria-hidden className='w-3.5 h-3.5 text-muted-foreground' />
            {LANGUAGES.map(({ code, label }, index) => (
                <span key={code} className='flex items-center gap-2'>
                    {index > 0 && <span className='text-muted-foreground/50'>·</span>}
                    <button
                        type='button'
                        lang={langAttribute(code)}
                        aria-pressed={code === currentLanguage}
                        onClick={() => reloadInLanguage(code)}
                        className={cn(
                            'bg-transparent border-0 p-0 cursor-pointer tracking-wide transition-colors duration-150',
                            code === currentLanguage
                                ? 'text-foreground font-medium'
                                : 'text-muted-foreground hover:text-foreground'
                        )}
                    >
                        {label}
                    </button>
                </span>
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
