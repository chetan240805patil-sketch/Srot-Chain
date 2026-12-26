import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';

import '../../app/providers.dart';
import '../../app/theme_provider.dart';
import '../../core/config.dart';
import '../../core/errors.dart';
import '../../shared/widgets/error_state.dart';
import '../../shared/widgets/loading_state.dart';

class LoginPage extends ConsumerStatefulWidget {
  const LoginPage({super.key});

  @override
  ConsumerState<LoginPage> createState() => _LoginPageState();
}

class _LoginPageState extends ConsumerState<LoginPage> {
  final _email = TextEditingController();
  final _password = TextEditingController(text: 'srotchain-demo');
  bool _loading = false;
  String? _error;

  @override
  void dispose() {
    _email.dispose();
    _password.dispose();
    super.dispose();
  }

  Future<void> _login() async {
    setState(() {
      _loading = true;
      _error = null;
    });
    try {
      await ref.read(sessionProvider).login(_email.text, _password.text);
      if (mounted) context.go('/dashboard');
    } catch (error) {
      final apiError = normalizeApiError(error);
      if (mounted) setState(() => _error = apiError.message);
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    final theme = ref.watch(themeControllerProvider);
    return Scaffold(
      appBar: AppBar(
        title: const Text('Srot Chain'),
        actions: [
          IconButton(
            tooltip: 'Toggle theme',
            onPressed: theme.toggle,
            icon: Icon(
              theme.mode == ThemeMode.dark ? Icons.light_mode : Icons.dark_mode,
            ),
          ),
          TextButton(
            onPressed: () => context.go('/verify'),
            child: const Text('Verify Batch'),
          ),
        ],
      ),
      body: SafeArea(
        child: LayoutBuilder(
          builder: (context, constraints) => SingleChildScrollView(
            padding: const EdgeInsets.all(20),
            child: ConstrainedBox(
              constraints: BoxConstraints(
                minHeight: constraints.maxHeight - 40,
              ),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  const SizedBox(height: 20),
                  Text(
                    'Welcome back',
                    style: Theme.of(context).textTheme.headlineMedium?.copyWith(
                      fontWeight: FontWeight.bold,
                    ),
                  ),
                  const SizedBox(height: 6),
                  const Text('Sign in to Srot Chain'),
                  const SizedBox(height: 24),
                  TextField(
                    controller: _email,
                    keyboardType: TextInputType.emailAddress,
                    decoration: const InputDecoration(
                      labelText: 'Email',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.email_outlined),
                    ),
                  ),
                  const SizedBox(height: 12),
                  TextField(
                    controller: _password,
                    obscureText: true,
                    decoration: const InputDecoration(
                      labelText: 'Password',
                      border: OutlineInputBorder(),
                      prefixIcon: Icon(Icons.lock_outline),
                    ),
                  ),
                  if (AppConfig.useMock) ...[
                    const SizedBox(height: 8),
                    const Text(
                      'Mock mode password: srotchain-demo',
                      style: TextStyle(fontSize: 12),
                    ),
                  ],
                  const SizedBox(height: 20),
                  if (_loading)
                    const LoadingState(label: 'Signing in…')
                  else
                    FilledButton(
                      onPressed: _login,
                      style: FilledButton.styleFrom(
                        minimumSize: const Size.fromHeight(48),
                      ),
                      child: const Text('Sign in'),
                    ),
                  if (_error != null)
                    Padding(
                      padding: const EdgeInsets.only(top: 12),
                      child: ErrorState(message: _error!, onRetry: _login),
                    ),
                ],
              ),
            ),
          ),
        ),
      ),
    );
  }
}
