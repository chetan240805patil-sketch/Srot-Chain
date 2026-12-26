import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../data/repositories.dart';

class SessionController extends ChangeNotifier {
  SessionController(this._authRepository);
  final AuthRepository _authRepository;
  Map<String, dynamic>? _user;
  bool _restoring = true;

  Map<String, dynamic>? get user => _user;
  String? get role => _user?['role']?.toString();
  bool get isAuthenticated => _user != null;
  bool get restoring => _restoring;

  Future<void> restore() async {
    try {
      final result = await _authRepository.me();
      _user = result['user'] is Map ? Map<String, dynamic>.from(result['user']) : null;
    } catch (_) {
      _user = null;
    } finally {
      _restoring = false;
      notifyListeners();
    }
  }

  Future<Map<String, dynamic>> login(String email, String password) async {
    final result = await _authRepository.login(email, password);
    if (result['user'] is Map) {
      _user = Map<String, dynamic>.from(result['user']);
      notifyListeners();
    }
    return result;
  }

  Future<void> logout() async {
    await _authRepository.logout();
    _user = null;
    notifyListeners();
  }
}
