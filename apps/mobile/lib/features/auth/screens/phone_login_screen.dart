import 'dart:async';
import 'package:flutter/material.dart';
import 'package:go_router/go_router.dart';
import 'package:supabase_flutter/supabase_flutter.dart';
import '../../../core/constants/app_colors.dart';
import '../../../core/extensions/context_extensions.dart';

class PhoneLoginScreen extends StatefulWidget {
  const PhoneLoginScreen({super.key});

  @override
  State<PhoneLoginScreen> createState() => _PhoneLoginScreenState();
}

class _PhoneLoginScreenState extends State<PhoneLoginScreen> {
  final _phoneController = TextEditingController();
  final _otpController = TextEditingController();
  String _countryCode = '+91';
  bool _otpSent = false;
  bool _loading = false;
  int _resendSeconds = 0;
  Timer? _timer;

  static const _countryCodes = ['+91', '+1', '+44', '+971', '+65', '+61'];

  @override
  void dispose() {
    _timer?.cancel();
    _phoneController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  String get _e164 => '$_countryCode${_phoneController.text.replaceAll(RegExp(r'\D'), '')}';

  void _startTimer() {
    _timer?.cancel();
    setState(() => _resendSeconds = 30);
    _timer = Timer.periodic(const Duration(seconds: 1), (t) {
      if (_resendSeconds <= 1) {
        t.cancel();
        if (mounted) setState(() => _resendSeconds = 0);
      } else {
        if (mounted) setState(() => _resendSeconds--);
      }
    });
  }

  Future<void> _sendOtp() async {
    if (_phoneController.text.trim().length < 7) {
      context.showSnackBar('Enter a valid mobile number', isError: true);
      return;
    }
    setState(() => _loading = true);
    try {
      await Supabase.instance.client.auth.signInWithOtp(phone: _e164);
      if (mounted) {
        setState(() => _otpSent = true);
        _startTimer();
        context.showSnackBar('OTP sent to $_e164');
      }
    } catch (e) {
      if (mounted) context.showSnackBar('Failed to send OTP: $e', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _verifyOtp() async {
    final token = _otpController.text.trim();
    if (token.length != 6) {
      context.showSnackBar('Enter the 6-digit OTP', isError: true);
      return;
    }
    setState(() => _loading = true);
    try {
      final res = await Supabase.instance.client.auth.verifyOTP(
        phone: _e164,
        token: token,
        type: OtpType.sms,
      );
      if (res.user != null) {
        await Supabase.instance.client.from('profiles').update({
          'phone': _e164,
          'phone_verified_at': DateTime.now().toIso8601String(),
        }).eq('id', res.user!.id);
      }
      if (mounted) context.go('/onboarding');
    } catch (e) {
      if (mounted) context.showSnackBar('Invalid OTP: $e', isError: true);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(title: const Text('Phone Sign In')),
      body: Padding(
        padding: const EdgeInsets.all(24),
        child: Column(
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            const Icon(Icons.phone_android_rounded, size: 48, color: AppColors.primary),
            const SizedBox(height: 16),
            Text(
              _otpSent ? 'Enter Verification Code' : 'Sign in with Mobile Number',
              style: const TextStyle(fontSize: 22, fontWeight: FontWeight.bold),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 8),
            Text(
              _otpSent
                  ? 'We sent a 6-digit code to $_e164'
                  : 'Use your mobile number for Personal or Company chats',
              style: const TextStyle(color: AppColors.textSecondary),
              textAlign: TextAlign.center,
            ),
            const SizedBox(height: 28),
            if (!_otpSent) ...[
              Row(
                children: [
                  DropdownButton<String>(
                    value: _countryCode,
                    items: _countryCodes
                        .map((c) => DropdownMenuItem(value: c, child: Text(c)))
                        .toList(),
                    onChanged: (v) => setState(() => _countryCode = v ?? '+91'),
                  ),
                  const SizedBox(width: 12),
                  Expanded(
                    child: TextField(
                      controller: _phoneController,
                      keyboardType: TextInputType.phone,
                      decoration: const InputDecoration(
                        labelText: 'Mobile Number',
                        hintText: '9876543210',
                      ),
                    ),
                  ),
                ],
              ),
              const SizedBox(height: 24),
              FilledButton(
                onPressed: _loading ? null : _sendOtp,
                child: _loading
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Send OTP'),
              ),
            ] else ...[
              TextField(
                controller: _otpController,
                keyboardType: TextInputType.number,
                maxLength: 6,
                textAlign: TextAlign.center,
                style: const TextStyle(fontSize: 20, letterSpacing: 6),
                decoration: const InputDecoration(labelText: '6-Digit OTP'),
              ),
              const SizedBox(height: 16),
              FilledButton(
                onPressed: _loading ? null : _verifyOtp,
                child: _loading
                    ? const SizedBox(
                        height: 18,
                        width: 18,
                        child: CircularProgressIndicator(strokeWidth: 2, color: Colors.white),
                      )
                    : const Text('Verify & Continue'),
              ),
              const SizedBox(height: 12),
              Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  TextButton(
                    onPressed: () => setState(() => _otpSent = false),
                    child: const Text('Change Number'),
                  ),
                  TextButton(
                    onPressed: _resendSeconds == 0 && !_loading ? _sendOtp : null,
                    child: Text(_resendSeconds > 0 ? 'Resend in ${_resendSeconds}s' : 'Resend OTP'),
                  ),
                ],
              ),
            ],
            const Spacer(),
            TextButton(
              onPressed: () => context.go('/login'),
              child: const Text('Sign in with Email instead'),
            ),
          ],
        ),
      ),
    );
  }
}
