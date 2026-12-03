@include('partials/admin.settings.notice')

@section('settings::nav')
    @yield('settings::notice')
    <div class="row">
        <div class="col-xs-12">
            <div class="nav-tabs-custom nav-tabs-floating">
                <ul class="nav nav-tabs">
                    <li @if($activeTab === 'basic')class="active"@endif><a href="{{ route('admin.settings') }}">{{ __('General') }}</a></li>
                    <li @if($activeTab === 'appearance')class="active"@endif><a href="{{ route('admin.settings.appearance') }}">{{ __('Appearance') }}</a></li>
                    <li @if($activeTab === 'quotas')class="active"@endif><a href="{{ route('admin.settings.quotas') }}">{{ __('Quotas') }}</a></li>
                    <li @if($activeTab === 'mail')class="active"@endif><a href="{{ route('admin.settings.mail') }}">{{ __('Mail') }}</a></li>
                    <li @if($activeTab === 'advanced')class="active"@endif><a href="{{ route('admin.settings.advanced') }}">{{ __('Advanced') }}</a></li>
                </ul>
            </div>
        </div>
    </div>
@endsection
