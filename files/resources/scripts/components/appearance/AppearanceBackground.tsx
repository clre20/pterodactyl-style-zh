import { useLocation } from '@tanstack/react-router';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { useAppearance } from '@/lib/appearance';
import './appearance.css';

const REDUCED_MOTION = '(prefers-reduced-motion: reduce)';

const subscribeReducedMotion = (listener: () => void) => {
    const query = window.matchMedia?.(REDUCED_MOTION);

    query?.addEventListener('change', listener);

    return () => query?.removeEventListener('change', listener);
};

const prefersReducedMotion = () => window.matchMedia?.(REDUCED_MOTION).matches ?? false;

const cssUrl = (url: string) => `url(${JSON.stringify(url)})`;

interface Slides {
    current?: string;
    /** The image fading out, once the slideshow has moved on. */
    previous?: string;
    /** The image after this one, to fetch ahead. */
    next?: string;
}

/** The images to show for a random start (`seed`, 0 to 1), moved on by `step` slides in a slideshow. */
const pickSlides = (images: readonly string[], seed: number, step: number, slideshow: boolean): Slides => {
    const count = images.length;

    if (count === 0) {
        return {};
    }

    const index = (Math.floor(seed * count) + (slideshow ? step : 0)) % count;

    if (!slideshow) {
        return { current: images[index] };
    }

    return {
        current: images[index],
        previous: step > 0 ? images[(index - 1 + count) % count] : undefined,
        next: images[(index + 1) % count],
    };
};

/**
 * The backgrounds uploaded under Admin → Settings → Appearance, fixed behind every page. Sign-in pages show
 * the login backgrounds (else the page ones). With several images the panel shows one picked at random per
 * visit, or cycles through them with a crossfade; the slideshow stays on one image when the user prefers
 * reduced motion, and does not advance while the tab is hidden.
 */
export default function AppearanceBackground() {
    const { backgrounds } = useAppearance();
    const pathname = useLocation({ select: (location) => location.pathname });
    const onAuthPage = pathname === '/auth' || pathname.startsWith('/auth/');
    const useLogin = onAuthPage && backgrounds.login.length > 0;
    const images = useLogin ? backgrounds.login : backgrounds.page;
    const reducedMotion = useSyncExternalStore(subscribeReducedMotion, prefersReducedMotion, () => false);
    const slideshow = backgrounds.mode === 'slideshow' && images.length > 1 && !reducedMotion;
    const interval = Math.max(5, backgrounds.interval) * 1000;

    // Picked once per page load, so client-side navigation keeps the same image.
    const [seed] = useState(() => Math.random());
    const [step, setStep] = useState(0);

    useEffect(() => {
        if (!slideshow) {
            return;
        }

        const timer = window.setInterval(() => {
            if (!document.hidden) {
                setStep((value) => value + 1);
            }
        }, interval);

        return () => window.clearInterval(timer);
    }, [slideshow, interval]);

    const { current, previous, next } = pickSlides(images, seed, step, slideshow);

    // Fetch the next slide ahead of time so the crossfade does not reveal a half-loaded image.
    useEffect(() => {
        if (next) {
            new Image().src = next;
        }
    }, [next]);

    useEffect(() => {
        const root = document.documentElement;

        if (current) {
            root.dataset.appearanceBackground = useLogin ? 'login' : 'page';
        } else {
            delete root.dataset.appearanceBackground;
        }

        return () => {
            delete root.dataset.appearanceBackground;
        };
    }, [current, useLogin]);

    if (!current) {
        return null;
    }

    return (
        <div data-ui='appearance-background' data-target={useLogin ? 'login' : 'page'} aria-hidden>
            {previous && previous !== current && (
                <div key={`previous-${previous}`} data-part='image' style={{ backgroundImage: cssUrl(previous) }} />
            )}
            <div
                key={current}
                data-part='image'
                data-state={previous ? 'entering' : undefined}
                style={{ backgroundImage: cssUrl(current) }}
            />
            <div data-part='scrim' />
        </div>
    );
}
