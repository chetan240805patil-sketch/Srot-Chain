import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import '../core/api_client.dart';
import '../core/errors.dart';

abstract class AuthRepository {
  Future<Map<String, dynamic>> register(Map<String, dynamic> payload);
  Future<Map<String, dynamic>> login(String email, String password);
  Future<Map<String, dynamic>> me();
  Future<Map<String, dynamic>> logout();
}

abstract class VerifyRepository {
  Future<Map<String, dynamic>> lookup(String batchId);
  Future<Map<String, dynamic>> toggleDemoCorruption();
}

class MockAuthRepository implements AuthRepository {
  MockAuthRepository(this._storage);
  final FlutterSecureStorage _storage;

  static const users = {
    'rajesh.patil@srot-chain.in': {'id': 'u_farmer', 'name': 'Rajesh Patil', 'role': 'farmer'},
    'ops@srot-chain.in': {'id': 'u_dist', 'name': 'GreenGrow Agri Inputs', 'role': 'distributor'},
    'fleet@srot-chain.in': {'id': 'u_trans', 'name': 'Mahadev Transports', 'role': 'transporter'},
    'intake@srot-chain.in': {'id': 'u_fact', 'name': 'Shree Grains Processing', 'role': 'factory'},
    'admin@srot-chain.in': {'id': 'u_admin', 'name': 'Platform Admin', 'role': 'admin'},
  };

  @override
  Future<Map<String, dynamic>> register(Map<String, dynamic> payload) async {
    await Future<void>.delayed(const Duration(milliseconds: 180));
    return {'message': 'Registration submitted for approval.', 'user': {...payload, 'status': 'pending'}};
  }

  @override
  Future<Map<String, dynamic>> login(String email, String password) async {
    await Future<void>.delayed(const Duration(milliseconds: 250));
    final normalized = email.trim().toLowerCase();
    if (password != 'srotchain-demo' || !users.containsKey(normalized)) {
      throw ApiException(401, 'Invalid email or password.');
    }
    final raw = users[normalized]!;
    final user = {...raw, 'email': normalized, 'status': 'active'};
    await _storage.write(key: 'srot-chain-access-token', value: 'mock.${raw['id']}.simulated');
    await _storage.write(key: 'srot-chain-user', value: user.toString());
    return {'user': user, 'accessToken': 'mock.${raw['id']}.simulated'};
  }

  @override
  Future<Map<String, dynamic>> me() async {
    final token = await _storage.read(key: 'srot-chain-access-token');
    if (token == null) return {'user': null};
    final id = token.split('.').length > 1 ? token.split('.')[1] : '';
    final entry = users.entries.where((item) => item.value['id'] == id).firstOrNull;
    if (entry == null) return {'user': null};
    return {'user': {...entry.value, 'email': entry.key, 'status': 'active'}};
  }

  @override
  Future<Map<String, dynamic>> logout() async {
    await _storage.delete(key: 'srot-chain-access-token');
    await _storage.delete(key: 'srot-chain-user');
    return {'success': true};
  }
}

class RealAuthRepository implements AuthRepository {
  RealAuthRepository(this._client, this._storage);
  final ApiClient _client;
  final FlutterSecureStorage _storage;

  @override
  Future<Map<String, dynamic>> register(Map<String, dynamic> payload) => _client.post('/auth/register', payload, public: true);

  @override
  Future<Map<String, dynamic>> login(String email, String password) async {
    final result = await _client.post('/auth/login', {'email': email, 'password': password}, public: true);
    final token = result['accessToken']?.toString();
    if (token != null) await _storage.write(key: 'srot-chain-access-token', value: token);
    return result;
  }

  @override
  Future<Map<String, dynamic>> me() => _client.get('/auth/me');

  @override
  Future<Map<String, dynamic>> logout() async {
    final result = await _client.post('/auth/logout', null);
    await _storage.delete(key: 'srot-chain-access-token');
    return result;
  }
}

class MockVerifyRepository implements VerifyRepository {
  bool _corrupted = false;

  @override
  Future<Map<String, dynamic>> lookup(String batchId) async {
    await Future<void>.delayed(const Duration(milliseconds: 180));
    if (batchId.trim().isEmpty) throw ApiException(400, 'Enter a batch ID.');
    final batch = {'id': batchId.trim().toUpperCase(), 'crop': 'Wheat', 'declared': 1000, 'unit': 'kg', 'grade': 'A', 'status': 'verified'};
    return {
      'batch': batch,
      'batchType': 'produce',
      'checkpoints': [],
      'receipt': null,
      'payment': null,
      'dispute': null,
      'events': [],
      'onChainRecord': {'network': 'Polygon Amoy', 'contractAddress': '0x0000000000000000000000000000000000000000'},
      'onChainHash': '0x${batchId.hashCode.abs().toRadixString(16).padLeft(64, '0')}',
      'computedHash': _corrupted ? '0xSIMULATED_CORRUPTED' : '0x${batchId.hashCode.abs().toRadixString(16).padLeft(64, '0')}',
      'differingFields': _corrupted ? ['grade'] : [],
      'latestPing': null,
    };
  }

  @override
  Future<Map<String, dynamic>> toggleDemoCorruption() async {
    _corrupted = !_corrupted;
    return {'corrupted': _corrupted};
  }
}

class RealVerifyRepository implements VerifyRepository {
  RealVerifyRepository(this._client);
  final ApiClient _client;
  @override
  Future<Map<String, dynamic>> lookup(String batchId) => _client.get('/verify/$batchId', public: true);
  @override
  Future<Map<String, dynamic>> toggleDemoCorruption() async => throw ApiException(403, 'Demo integrity toggle is unavailable in real mode.');
}

extension<T> on Iterable<T> {
  T? get firstOrNull {
    for (final value in this) {
      return value;
    }
    return null;
  }
}
