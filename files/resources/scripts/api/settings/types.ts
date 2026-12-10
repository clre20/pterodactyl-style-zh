export interface SiteSettings {
    name: string;
    /** Where the logo uploaded in the admin settings is served from, if there is one. */
    logo: string | null;
    locale: string;
    /** Installed pterodactyl-style-zh theme version, from config/style-zh.php. */
    themeVersion?: string | null;
    userAvatarsEnabled: boolean;
    recaptcha: {
        enabled: boolean;
        siteKey: string;
    };
}
