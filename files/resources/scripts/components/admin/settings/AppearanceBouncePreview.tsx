import { RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import Label from '@/components/elements/Label';
import { __ } from '@/i18n';
import { motionAllowed } from '@/lib/motion';
import { springCssEasing, springFor } from '@/lib/spring';

/** Where the count demo lands. */
const COUNT_TARGET = 100;

/**
 * Plays a few demo animations with the spring for `bounce`, without saving anything: a ball drops in,
 * a button pops back from a press, a pill slides across and a number counts up. They replay whenever
 * `bounce` changes. Nothing moves when the viewer prefers reduced motion.
 */
export default function AppearanceBouncePreview({ bounce }: { bounce: number }) {
    const spring = springFor(bounce);
    const ball = useRef<HTMLSpanElement>(null);
    const press = useRef<HTMLSpanElement>(null);
    const pill = useRef<HTMLSpanElement>(null);
    const count = useRef<HTMLSpanElement>(null);
    // The pill slides to the other side on every replay.
    const right = useRef(false);
    const [replays, setReplays] = useState(0);

    useEffect(() => {
        if (!motionAllowed()) {
            return;
        }

        const timing: KeyframeAnimationOptions = {
            duration: spring.duration,
            easing: springCssEasing(spring),
            fill: 'both',
        };
        const animations: Animation[] = [];
        const play = (element: HTMLElement | null, keyframes: Keyframe[]) => {
            // Without the Web Animations API (as in tests) the demos simply stay put.
            if (element && 'animate' in element) {
                animations.push(element.animate(keyframes, timing));
            }
        };

        const from = right.current ? 'translateX(100%)' : 'none';
        const to = right.current ? 'none' : 'translateX(100%)';

        right.current = !right.current;

        play(ball.current, [{ transform: 'translateY(-64px)' }, { transform: 'none' }]);
        play(press.current, [{ transform: 'scale(0.6)' }, { transform: 'none' }]);
        play(pill.current, [{ transform: from }, { transform: to }]);

        let start: number | null = null;
        let frame = requestAnimationFrame(function step(now) {
            start ??= now;
            const progress = Math.min(1, (now - start) / spring.duration);

            if (count.current) {
                count.current.textContent = String(Math.round(spring.easing(progress) * COUNT_TARGET));
            }

            if (progress < 1) {
                frame = requestAnimationFrame(step);
            }
        });

        return () => {
            cancelAnimationFrame(frame);

            for (const animation of animations) {
                animation.cancel();
            }
        };
    }, [spring, replays]);

    const lane = 'flex flex-col items-center gap-2';
    const stage =
        'relative flex h-28 w-full items-end justify-center overflow-hidden rounded-lg border border-border bg-muted/40 pb-8';
    const caption = 'text-xs text-muted-foreground';

    return (
        <div className='mt-4' data-bounce-preview=''>
            <div className='mb-2 flex items-center justify-between gap-2'>
                <Label>{__('Preview')}</Label>
                <button
                    type='button'
                    onClick={() => setReplays((value) => value + 1)}
                    className='inline-flex items-center gap-1 text-xs text-muted-foreground transition-colors hover:text-foreground'
                >
                    <RotateCcw aria-hidden className='size-3.5' />
                    {__('Replay')}
                </button>
            </div>
            <div aria-hidden className='grid grid-cols-2 gap-3 sm:grid-cols-4'>
                <div className={lane}>
                    <div className={stage}>
                        <span
                            ref={ball}
                            data-bounce-demo='ball'
                            className='block size-7 rounded-full bg-primary shadow-md'
                        />
                    </div>
                    <span className={caption}>{__('Drop in')}</span>
                </div>
                <div className={lane}>
                    <div className={stage}>
                        <span
                            ref={press}
                            data-bounce-demo='press'
                            className='inline-flex h-9 items-center rounded-md bg-primary px-4 text-sm font-medium text-primary-foreground shadow-md'
                        >
                            {__('Press')}
                        </span>
                    </div>
                    <span className={caption}>{__('Press')}</span>
                </div>
                <div className={lane}>
                    <div className={stage}>
                        <span className='relative mx-3 flex h-9 w-full max-w-40 overflow-hidden rounded-full border border-border bg-background/60'>
                            <span
                                ref={pill}
                                data-bounce-demo='pill'
                                className='absolute inset-y-1 left-1 w-[calc(50%-4px)] rounded-full bg-primary/80'
                            />
                        </span>
                    </div>
                    <span className={caption}>{__('Slide')}</span>
                </div>
                <div className={lane}>
                    <div className={stage}>
                        <span
                            ref={count}
                            data-bounce-demo='count'
                            className='font-mono text-3xl font-semibold text-foreground tabular-nums'
                        >
                            {COUNT_TARGET}
                        </span>
                    </div>
                    <span className={caption}>{__('Count')}</span>
                </div>
            </div>
            <p className='m-0 mt-2 text-xs text-muted-foreground'>
                {__('Settles in about {{seconds}} s.', { seconds: (spring.duration / 1000).toFixed(1) })}
            </p>
        </div>
    );
}
