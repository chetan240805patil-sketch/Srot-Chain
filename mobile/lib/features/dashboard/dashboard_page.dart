import 'package:flutter/material.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../../app/providers.dart';
import '../../shared/widgets/role_badge.dart';

class DashboardPage extends ConsumerWidget {
  const DashboardPage({super.key});
  @override
  Widget build(BuildContext context, WidgetRef ref) {
    final session = ref.watch(sessionProvider);
    final role = session.role ?? 'unknown';
    return Scaffold(appBar: AppBar(title: const Text('Srot Chain'), actions: [IconButton(tooltip: 'Verify batch', onPressed: () => context.go('/verify'), icon: const Icon(Icons.qr_code_scanner))]), body: SafeArea(child: ListView(padding: const EdgeInsets.all(20), children: [RoleBadge(role), const SizedBox(height: 16), Text('Welcome, ${session.user?['name'] ?? 'User'}', style: Theme.of(context).textTheme.headlineSmall), const SizedBox(height: 24), Card(child: ListTile(title: const Text('Foundation dashboard'), subtitle: Text('Role-based shell ready for $role features.'))), const SizedBox(height: 12), OutlinedButton(onPressed: () async { await session.logout(); if (context.mounted) context.go('/login'); }, child: const Text('Sign out'))])));
  }
}
