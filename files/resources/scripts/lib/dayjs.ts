import dayjs from 'dayjs';
import advancedFormat from 'dayjs/plugin/advancedFormat';
import relativeTime from 'dayjs/plugin/relativeTime';
import 'dayjs/locale/zh-tw';
import { currentLanguage } from '@/i18n';

// Import dayjs from this module so these plugins are registered.
dayjs.extend(advancedFormat);
dayjs.extend(relativeTime);

// Relative times ("3 hours ago") and month/weekday names follow the interface language.
if (currentLanguage === 'zh') {
    dayjs.locale('zh-tw');
}

export default dayjs;
