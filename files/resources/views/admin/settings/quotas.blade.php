@extends('layouts.admin')
@include('partials/admin.settings.nav', ['activeTab' => 'quotas'])

@section('title')
    {{ __('Quotas') }}
@endsection

@section('content-header')
    <h1>{{ __('Quotas') }}<small>{{ __('Let users create and manage their own servers.') }}</small></h1>
    <ol class="breadcrumb">
        <li><a href="{{ route('admin.index') }}">{{ __('Admin') }}</a></li>
        <li class="active">{{ __('Settings') }}</li>
    </ol>
@endsection

@section('content')
    @yield('settings::nav')
    <form action="{{ route('admin.settings.quotas') }}" method="POST">
        <div class="row">
            <div class="col-xs-12">
                <div class="box">
                    <div class="box-header with-border">
                        <h3 class="box-title">{{ __('Self-service servers') }}</h3>
                    </div>
                    <div class="box-body">
                        <div class="row">
                            <div class="form-group col-md-4">
                                <label class="control-label" for="quota-enabled">{{ __('Status') }}</label>
                                <select id="quota-enabled" name="enabled" class="form-control">
                                    <option value="0" @if(!$enabled) selected @endif>{{ __('Disabled') }}</option>
                                    <option value="1" @if($enabled) selected @endif>{{ __('Enabled') }}</option>
                                </select>
                            </div>
                            <div class="col-md-8">
                                <p class="text-muted small" style="margin-top: 26px;">
                                    {{ __('When enabled, users see their quota on the server list and can create servers, change their resources and delete them, within their quota. Every server a user owns counts towards it, including servers created here in the admin area.') }}
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
            <div class="col-xs-12">
                <div class="box">
                    <div class="box-header with-border">
                        <h3 class="box-title">{{ __('Default quota') }}</h3>
                    </div>
                    <div class="box-body">
                        <p class="text-muted small">{{ __('Applies to every user without their own quota. Leave it at 0 to only let users you choose create servers; set a user\'s own quota on their page under Users.') }}</p>
                        @include('partials.admin.quota-fields', ['values' => $values, 'optional' => false, 'defaults' => $values])
                    </div>
                    <div class="box-footer">
                        {!! csrf_field() !!}
                        {!! method_field('PATCH') !!}
                        <button type="submit" class="btn btn-sm btn-primary pull-right">{{ __('Save') }}</button>
                    </div>
                </div>
            </div>
        </div>
    </form>
@endsection
