import { useAppearance } from '@/lib/appearance';

/** The footer text set under Admin → Settings → Appearance, at the bottom of every page; nothing when unset. */
export default function AppearanceFooter() {
    const { footerText } = useAppearance();

    if (!footerText) {
        return null;
    }

    return (
        <footer
            data-ui='appearance-footer'
            className='page-width py-6 text-center text-xs text-muted-foreground whitespace-pre-line break-words'
        >
            {footerText}
        </footer>
    );
}
