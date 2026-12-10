<!DOCTYPE html>
<html lang="{{ app()->getLocale() === 'zh' ? 'zh-Hant' : str_replace('_', '-', app()->getLocale()) }}">

<head>
    <meta name="viewport" content="width=device-width, initial-scale=1.0" />
    <meta http-equiv="Content-Type" content="text/html; charset=UTF-8" />
    <meta name="color-scheme" content="light" />
    <meta name="supported-color-schemes" content="light" />

    <style type="text/css" rel="stylesheet" media="all">
        @media only screen and (max-width: 600px) {
            .email-card-cell {
                padding: 28px 22px !important;
            }

            .email-outer {
                padding: 24px 12px !important;
            }
        }
    </style>
</head>

<?php
// A light card design: email clients do not support backdrop blur and many force their
// own dark mode, so a plain light layout with the panel's accent colours reads best.
$font = "font-family: 'Noto Sans TC', 'PingFang TC', 'Microsoft JhengHei', -apple-system, 'Segoe UI', Arial, sans-serif;";
// Buttons, links and the top bar follow the accent chosen under Admin -> Settings -> Appearance.
$accentA = '#6366f1';
$accentB = '#0ea5e9';
try {
    // Null when the preset keeps the theme's own colours: the defaults above apply then.
    $colors = app(\Pterodactyl\Services\Appearance\AppearanceSettings::class)->accentColors();
    $accentA = $colors['primary'] ?? $accentA;
    $accentB = $colors['secondary'] ?? $accentB;
} catch (\Throwable) {
    // Settings unavailable: keep the default accent.
}
$isError = $level === 'error';
$accent = $isError ? '#dc4d4d' : $accentA;
$accentBar = $isError
    ? 'background-color: #dc4d4d; background-image: linear-gradient(90deg, #f87171, #fb923c);'
    : "background-color: {$accentA}; background-image: linear-gradient(90deg, {$accentA}, {$accentB});";
$iconBg = $isError ? '#fdecec' : '#e8f8f1';
$iconBorder = $isError ? '#f6c9c9' : '#bfe8d5';
$iconColor = $isError ? '#d93636' : '#0f9d6b';
// The logo uploaded under Admin -> Settings, as an absolute address mail clients can load.
try {
    $brandLogo = \Pterodactyl\Actions\Settings\ReplaceBrandLogo::url();
    $brandLogo = $brandLogo !== null ? url($brandLogo) : null;
} catch (\Throwable) {
    $brandLogo = null;
}
$appName = config('app.name', 'Pterodactyl');
?>

<body style="margin: 0; padding: 0; width: 100%; background-color: #f3f5fa; {{ $font }}">
    <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="background-color: #f3f5fa;">
        <tr>
            <td class="email-outer" align="center" style="padding: 40px 16px;">
                <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="max-width: 600px;">
                    <!-- Logo -->
                    <tr>
                        <td align="center" style="padding-bottom: 26px;">
                            <a href="{{ url('/') }}" target="_blank" style="text-decoration: none;">
                                <table cellpadding="0" cellspacing="0" role="presentation">
                                    <tr>
                                        @if ($brandLogo)
                                            <td style="width: 38px; height: 38px;"><img src="{{ $brandLogo }}" width="38" height="38" alt="" style="display: block; width: 38px; height: 38px; border-radius: 9px; border: 0;"></td>
                                        @else
                                            <td style="width: 38px; height: 38px; border-radius: 11px; background-color: {{ $accentA }}; background-image: linear-gradient(135deg, {{ $accentA }}, {{ $accentB }}); text-align: center; vertical-align: middle; color: #ffffff; font-weight: 800; font-size: 18px; {{ $font }}">&Lambda;</td>
                                        @endif
                                        <td style="padding-left: 12px; color: #1f2937; font-size: 20px; font-weight: 600; {{ $font }}">{{ $appName }}</td>
                                    </tr>
                                </table>
                            </a>
                        </td>
                    </tr>

                    <!-- Card -->
                    <tr>
                        <td style="border-radius: 18px; background-color: #ffffff; border: 1px solid #e3e7f0; box-shadow: 0 8px 24px rgba(31, 41, 55, 0.06); overflow: hidden;">
                            <table width="100%" cellpadding="0" cellspacing="0" role="presentation">
                                <tr>
                                    <td style="height: 6px; line-height: 6px; font-size: 0; border-radius: 18px 18px 0 0; {{ $accentBar }}">&nbsp;</td>
                                </tr>
                                <tr>
                                    <td class="email-card-cell" style="padding: 40px 44px; {{ $font }}">
                                        <table cellpadding="0" cellspacing="0" role="presentation" style="margin-bottom: 22px;">
                                            <tr>
                                                <td style="width: 54px; height: 54px; border-radius: 16px; background-color: {{ $iconBg }}; border: 1px solid {{ $iconBorder }}; text-align: center; vertical-align: middle; color: {{ $iconColor }}; font-size: 26px; font-weight: 700;">
                                                    {{ $isError ? '!' : '✓' }}
                                                </td>
                                            </tr>
                                        </table>

                                        <!-- Greeting -->
                                        <h1 style="margin: 0 0 18px; color: #111827; font-size: 22px; font-weight: 700; line-height: 1.4; {{ $font }}">
                                            @if (! empty($greeting))
                                                {{ $greeting }}
                                            @else
                                                {{ $isError ? __('Whoops!') : __('Hello!') }}
                                            @endif
                                        </h1>

                                        <!-- Intro -->
                                        @foreach ($introLines as $line)
                                            <p style="margin: 0 0 12px; color: #4b5563; font-size: 15px; line-height: 1.8; {{ $font }}">{{ $line }}</p>
                                        @endforeach

                                        <!-- Action Button -->
                                        @if (isset($actionText))
                                            <table width="100%" cellpadding="0" cellspacing="0" role="presentation" style="margin: 28px 0 8px;">
                                                <tr>
                                                    <td align="center" style="border-radius: 12px; background-color: {{ $accent }};">
                                                        <a href="{{ $actionUrl }}" target="_blank" style="display: block; padding: 15px 0; border-radius: 12px; color: #ffffff; font-size: 16px; font-weight: 700; text-decoration: none; {{ $font }}">{{ $actionText }}</a>
                                                    </td>
                                                </tr>
                                            </table>
                                        @endif

                                        <!-- Outro -->
                                        @foreach ($outroLines as $line)
                                            <p style="margin: 16px 0 0; color: #4b5563; font-size: 15px; line-height: 1.8; {{ $font }}">{{ $line }}</p>
                                        @endforeach

                                        <!-- Salutation -->
                                        <p style="margin: 28px 0 0; color: #6b7280; font-size: 14px; line-height: 1.8; {{ $font }}">
                                            {{ __('Regards,') }}<br>{{ __(':app team', ['app' => $appName]) }}
                                        </p>
                                    </td>
                                </tr>
                            </table>
                        </td>
                    </tr>

                    <!-- Sub copy & footer -->
                    <tr>
                        <td align="center" style="padding: 26px 12px 0; color: #8a94a6; font-size: 12px; line-height: 1.8; {{ $font }}">
                            @if (isset($actionText))
                                {{ __('If the ":action" button does not work, copy this address into your browser:', ['action' => $actionText]) }}<br>
                                <a href="{{ $actionUrl }}" target="_blank" style="color: {{ $accentA }}; word-break: break-all;">{{ $actionUrl }}</a><br>
                            @endif
                            &copy; {{ date('Y') }} <a href="{{ url('/') }}" target="_blank" style="color: {{ $accentA }}; text-decoration: none;">{{ $appName }}</a>. {{ __('All rights reserved.') }}
                        </td>
                    </tr>
                </table>
            </td>
        </tr>
    </table>
</body>
</html>
