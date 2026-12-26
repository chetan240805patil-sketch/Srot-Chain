import 'package:flutter_riverpod/flutter_riverpod.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/api_client.dart';
import '../core/config.dart';
import '../data/repositories.dart';
import 'session.dart';

final secureStorageProvider = Provider<FlutterSecureStorage>((ref) => const FlutterSecureStorage());
final apiClientProvider = Provider<ApiClient>((ref) => ApiClient(storage: ref.watch(secureStorageProvider)));
final authRepositoryProvider = Provider<AuthRepository>((ref) {
  final storage = ref.watch(secureStorageProvider);
  return AppConfig.useMock ? MockAuthRepository(storage) : RealAuthRepository(ref.watch(apiClientProvider), storage);
});
final verifyRepositoryProvider = Provider<VerifyRepository>((ref) =>
    AppConfig.useMock ? MockVerifyRepository() : RealVerifyRepository(ref.watch(apiClientProvider)));
final sessionProvider = ChangeNotifierProvider<SessionController>((ref) {
  final session = SessionController(ref.watch(authRepositoryProvider));
  session.restore();
  return session;
});
