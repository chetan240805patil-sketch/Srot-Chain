import 'package:flutter/widgets.dart';
import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:go_router/go_router.dart';
import '../features/auth/login_page.dart';
import '../features/dashboard/dashboard_page.dart';
import '../features/verify/verify_page.dart';
import 'providers.dart';

GoRouter createRouter(WidgetRef ref) {
  final session = ref.read(sessionProvider);
  return GoRouter(initialLocation: '/login', refreshListenable: session, routes: [GoRoute(path: '/login', builder: (_, _) => const LoginPage()), GoRoute(path: '/verify', builder: (_, _) => const VerifyPage()), GoRoute(path: '/dashboard', builder: (_, _) => const DashboardPage())], redirect: (context, state) {
    if (session.restoring) return null;
    final publicRoutes = {'/login', '/verify'};
    final isPublic = publicRoutes.contains(state.matchedLocation);
    if (!session.isAuthenticated && !isPublic) return '/login';
    if (session.isAuthenticated && state.matchedLocation == '/login') return '/dashboard';
    return null;
  });
}
