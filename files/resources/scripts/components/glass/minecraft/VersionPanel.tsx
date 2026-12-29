import SwitchEggCard from '@/components/glass/settings/SwitchEggCard';
import { cn } from '@/lib/cn';
import CoreManager from './CoreManager';
import type { MinecraftServerInfo } from './useMinecraftServer';

/**
 * The Minecraft page's "Version & Core" tab (pterodactyl-style-zh): installing any core and version,
 * and moving the server to another egg an administrator grouped with this one.
 */
export default function VersionPanel({ info, className }: { info: MinecraftServerInfo; className?: string }) {
    return (
        <div className={cn('space-y-4', className)}>
            <CoreManager info={info} />
            <SwitchEggCard />
        </div>
    );
}
