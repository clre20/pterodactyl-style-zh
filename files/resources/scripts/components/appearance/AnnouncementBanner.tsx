import { X } from 'lucide-react';
import { useState } from 'react';
import { Alert } from '@/components/elements/alert';
import { __ } from '@/i18n';
import { useAppearance } from '@/lib/appearance';

const STORAGE_KEY = 'panel:announcement:dismissed';

const readDismissed = (): string | null => {
    try {
        return localStorage.getItem(STORAGE_KEY);
    } catch {
        return null;
    }
};

/**
 * The announcement set under Admin → Settings → Appearance, at the top of every signed-in page. Dismissing
 * it remembers its id in this browser; the id changes with the text or style, so a new message shows again.
 */
export default function AnnouncementBanner() {
    const { announcement } = useAppearance();
    const [dismissed, setDismissed] = useState(readDismissed);

    if (!announcement || dismissed === announcement.id) {
        return null;
    }

    const dismiss = () => {
        try {
            localStorage.setItem(STORAGE_KEY, announcement.id);
        } catch {
            // Without storage it is hidden until the next page load.
        }

        setDismissed(announcement.id);
    };

    return (
        <div data-ui='announcement' data-level={announcement.level} className='page-width mt-4'>
            <Alert type={announcement.level}>
                <div className='flex items-start gap-3'>
                    <span className='flex-1 whitespace-pre-line break-words'>{announcement.text}</span>
                    <button
                        type='button'
                        onClick={dismiss}
                        aria-label={__('Dismiss announcement')}
                        title={__('Dismiss announcement')}
                        className='-m-1 shrink-0 rounded-sm p-1 opacity-70 transition-opacity hover:opacity-100'
                    >
                        <X className='h-4 w-4' aria-hidden />
                    </button>
                </div>
            </Alert>
        </div>
    );
}
